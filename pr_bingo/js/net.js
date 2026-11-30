/**
 * Capa de Red en Tiempo Real Online para Bingo Pro (Zero-Config)
 * - MQTT 3.1.1 sobre WebSocket seguro (WSS) con failover automático entre brokers públicos
 * - Keepalive PINGREQ, reconexión automática con backoff y parser completo de frames MQTT
 * - Puente BroadcastChannel simultáneo para latencia 0 ms entre pestañas locales
 */
(function (global) {
  'use strict';

  const BROKERS = [
    { name: 'EMQX Cloud', url: 'wss://broker.emqx.io:8084/mqtt', protocol: 'mqtt' },
    { name: 'HiveMQ Cloud', url: 'wss://broker.hivemq.com:8884/mqtt', protocol: 'mqtt' }
  ];

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  function encodeUtf8(str) {
    const bytes = encoder.encode(str);
    const out = new Uint8Array(2 + bytes.length);
    out[0] = (bytes.length >> 8) & 0xff;
    out[1] = bytes.length & 0xff;
    out.set(bytes, 2);
    return out;
  }

  function encodeRemLen(len) {
    const out = [];
    do {
      let digit = len % 128;
      len = Math.floor(len / 128);
      if (len > 0) digit |= 0x80;
      out.push(digit);
    } while (len > 0);
    return new Uint8Array(out);
  }

  function buildConnectPacket(clientId, keepAliveSec) {
    // MQTT 3.1.1: Protocol Name "MQTT", Level 4, Clean Session 0x02
    const ka = keepAliveSec || 45;
    const varHeader = new Uint8Array([
      0x00, 0x04, 0x4d, 0x51, 0x54, 0x54,
      0x04, 0x02,
      (ka >> 8) & 0xff, ka & 0xff
    ]);
    const cidBytes = encodeUtf8(clientId);
    const rem = encodeRemLen(varHeader.length + cidBytes.length);
    const pkt = new Uint8Array(1 + rem.length + varHeader.length + cidBytes.length);
    pkt[0] = 0x10;
    pkt.set(rem, 1);
    pkt.set(varHeader, 1 + rem.length);
    pkt.set(cidBytes, 1 + rem.length + varHeader.length);
    return pkt;
  }

  function buildSubscribePacket(packetId, topicFilter) {
    const tBytes = encodeUtf8(topicFilter);
    const rem = encodeRemLen(2 + tBytes.length + 1);
    const pkt = new Uint8Array(1 + rem.length + 2 + tBytes.length + 1);
    pkt[0] = 0x82;
    pkt.set(rem, 1);
    pkt[1 + rem.length] = (packetId >> 8) & 0xff;
    pkt[2 + rem.length] = packetId & 0xff;
    pkt.set(tBytes, 3 + rem.length);
    pkt[pkt.length - 1] = 0x00; // QoS 0
    return pkt;
  }

  function buildPublishPacket(topic, jsonStr) {
    const tBytes = encodeUtf8(topic);
    const pBytes = encoder.encode(jsonStr);
    const rem = encodeRemLen(tBytes.length + pBytes.length);
    const pkt = new Uint8Array(1 + rem.length + tBytes.length + pBytes.length);
    pkt[0] = 0x30; // PUBLISH QoS 0
    pkt.set(rem, 1);
    pkt.set(tBytes, 1 + rem.length);
    pkt.set(pBytes, 1 + rem.length + tBytes.length);
    return pkt;
  }

  function buildPingReqPacket() {
    return new Uint8Array([0xc0, 0x00]);
  }

  function createRoomClient(options) {
    const roomCode = String(options.roomCode || 'BINGO1').toUpperCase();
    const role = options.role || 'player'; // 'host' | 'player'
    const senderId = options.senderId || ('u_' + Math.random().toString(36).slice(2, 10));
    const onMessage = options.onMessage || function () {};
    const onStatus = options.onStatus || function () {};

    const baseTopic = `javiergalilea/pr_bingo_v1/${roomCode}`;
    const hostTopic = `${baseTopic}/host`;
    const clientTopic = `${baseTopic}/client`;
    const subTopic = `${baseTopic}/#`;

    let ws = null;
    let bc = null;
    let brokerIndex = 0;
    let closedByUser = false;
    let pingTimer = null;
    let reconnectTimer = null;
    let reconnectAttempt = 0;
    let rxBuffer = new Uint8Array(0);
    let isMqttReady = false;
    const recentMsgIds = new Map();

    function isDuplicate(msgId) {
      if (!msgId) return false;
      const now = Date.now();
      if (recentMsgIds.has(msgId)) return true;
      recentMsgIds.set(msgId, now);
      if (recentMsgIds.size > 240) {
        for (const [k, ts] of recentMsgIds) {
          if (now - ts > 30000) recentMsgIds.delete(k);
        }
      }
      return false;
    }

    function dispatchIncoming(rawObj, via) {
      if (!rawObj || typeof rawObj !== 'object') return;
      if (rawObj._sid === senderId) return;
      if (rawObj._mid && isDuplicate(rawObj._mid)) return;
      onMessage(rawObj, via);
    }

    function appendRx(chunk) {
      const merged = new Uint8Array(rxBuffer.length + chunk.length);
      merged.set(rxBuffer, 0);
      merged.set(chunk, rxBuffer.length);
      rxBuffer = merged;
    }

    function parseRxBuffer() {
      while (rxBuffer.length >= 2) {
        const pktType = rxBuffer[0] & 0xf0;
        let multiplier = 1;
        let remLen = 0;
        let idx = 1;
        let completeLen = false;

        while (idx < rxBuffer.length && idx <= 4) {
          const b = rxBuffer[idx++];
          remLen += (b & 0x7f) * multiplier;
          multiplier *= 128;
          if ((b & 0x80) === 0) {
            completeLen = true;
            break;
          }
        }

        if (!completeLen) return; // Esperar más bytes
        const totalLen = idx + remLen;
        if (rxBuffer.length < totalLen) return; // Esperar resto del paquete

        const body = rxBuffer.subarray(idx, totalLen);
        const flags = rxBuffer[0] & 0x0f;
        rxBuffer = rxBuffer.subarray(totalLen);

        if (pktType === 0x20) {
          // CONNACK
          if (body.length >= 2 && body[1] === 0x00) {
            isMqttReady = true;
            reconnectAttempt = 0;
            try {
              ws.send(buildSubscribePacket(1, subTopic));
            } catch (_) {}
            onStatus('online', BROKERS[brokerIndex].name);
          }
        } else if (pktType === 0x30) {
          // PUBLISH
          if (body.length < 2) continue;
          const topicLen = (body[0] << 8) | body[1];
          const qos = (flags >> 1) & 0x03;
          let payloadOffset = 2 + topicLen + (qos > 0 ? 2 : 0);
          if (payloadOffset >= body.length) continue;
          try {
            const text = decoder.decode(body.subarray(payloadOffset));
            const obj = JSON.parse(text);
            dispatchIncoming(obj, 'mqtt');
          } catch (_) {}
        }
      }
    }

    function startBroadcastChannel() {
      if (typeof BroadcastChannel === 'undefined') return;
      try {
        bc = new BroadcastChannel('jg_bingo_pro_' + roomCode);
        bc.onmessage = function (ev) {
          dispatchIncoming(ev.data, 'local');
        };
      } catch (_) {}
    }

    function clearTimers() {
      if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
      if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    }

    function connectWs() {
      if (closedByUser) return;
      clearTimers();
      isMqttReady = false;
      rxBuffer = new Uint8Array(0);

      const broker = BROKERS[brokerIndex % BROKERS.length];
      onStatus('connecting', broker.name);

      try {
        const socket = new WebSocket(broker.url, broker.protocol);
        socket.binaryType = 'arraybuffer';
        ws = socket;

        const connectTimeout = setTimeout(() => {
          if (!isMqttReady && socket.readyState !== WebSocket.CLOSED) {
            try { socket.close(); } catch (_) {}
          }
        }, 7000);

        socket.onopen = function () {
          const cid = 'jg_bp_' + role[0] + '_' + senderId + '_' + Math.floor(Math.random() * 999);
          try {
            socket.send(buildConnectPacket(cid, 40));
          } catch (_) {}

          pingTimer = setInterval(() => {
            if (socket.readyState === WebSocket.OPEN) {
              try { socket.send(buildPingReqPacket()); } catch (_) {}
            }
          }, 22000);
        };

        socket.onmessage = function (ev) {
          clearTimeout(connectTimeout);
          if (ev.data instanceof ArrayBuffer) {
            appendRx(new Uint8Array(ev.data));
            parseRxBuffer();
          }
        };

        socket.onerror = function () {
          clearTimeout(connectTimeout);
        };

        socket.onclose = function () {
          clearTimeout(connectTimeout);
          clearTimers();
          isMqttReady = false;
          if (closedByUser) return;
          brokerIndex = (brokerIndex + 1) % BROKERS.length;
          reconnectAttempt++;
          const delay = Math.min(8000, 1200 + reconnectAttempt * 900);
          onStatus('reconnecting', 'Reconectando...');
          reconnectTimer = setTimeout(connectWs, delay);
        };
      } catch (_) {
        onStatus('local', 'Modo Local');
      }
    }

    function send(payload, channel) {
      const msg = Object.assign({}, payload, {
        _sid: senderId,
        _mid: senderId + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
        _ts: Date.now()
      });

      if (bc) {
        try { bc.postMessage(msg); } catch (_) {}
      }

      if (ws && ws.readyState === WebSocket.OPEN && isMqttReady) {
        const targetTopic = channel === 'host' ? hostTopic : clientTopic;
        try {
          ws.send(buildPublishPacket(targetTopic, JSON.stringify(msg)));
          return true;
        } catch (_) {}
      }
      return false;
    }

    function close() {
      closedByUser = true;
      clearTimers();
      isMqttReady = false;
      if (ws) {
        try { ws.close(); } catch (_) {}
        ws = null;
      }
      if (bc) {
        try { bc.close(); } catch (_) {}
        bc = null;
      }
    }

    startBroadcastChannel();
    connectWs();

    return {
      roomCode,
      senderId,
      send,
      close,
      isOnline: () => isMqttReady
    };
  }

  global.BingoNet = { createRoomClient };
})(typeof window !== 'undefined' ? window : globalThis);
