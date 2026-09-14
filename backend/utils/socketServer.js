const { Server } = require('socket.io');

let io = null;

/**
 * Initializes Socket.io attached to the Express HTTP Server
 * @param {Object} httpServer - Node.js HTTP Server instance
 */
const initSocketServer = (httpServer) => {
  try {
    io = new Server(httpServer, {
      cors: {
        origin: '*',
        methods: ['GET', 'POST'],
        credentials: true,
      },
      transports: ['websocket', 'polling'],
    });

    io.on('connection', (socket) => {
      console.log(`⚡ Socket client connected: ${socket.id}`);

      // Drivers join transporter broadcast room
      socket.on('join_transporters', () => {
        socket.join('transporters_room');
        console.log(`🚚 Socket ${socket.id} joined transporters_room`);
      });

      socket.on('disconnect', () => {
        console.log(`🔌 Socket client disconnected: ${socket.id}`);
      });
    });

    console.log('⚡ Socket.io Server initialized successfully.');
    return io;
  } catch (err) {
    console.error('❌ Socket.io initialization error:', err.message);
    return null;
  }
};

/**
 * Broadcasts a real-time event to all connected transporter clients
 * @param {String} event - Event name (e.g. 'NEW_JOB_AVAILABLE')
 * @param {Object} payload - Notification data
 */
const notifyTransporters = (event, payload) => {
  if (io) {
    io.to('transporters_room').emit(event, payload);
    io.emit(event, payload); // Global fallback broadcast for active listening dashboards
    console.log(`📢 Broadcasted '${event}' event to transporters:`, payload.orderId || payload.id);
  }
};

const getIo = () => io;

module.exports = {
  initSocketServer,
  notifyTransporters,
  getIo,
};
