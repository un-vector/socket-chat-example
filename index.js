const express = require('express');
const { createServer } = require('node:http');
const { join } = require('node:path');
const { Server } = require('socket.io');

const app = express();
const server = createServer(app);

const io = new Server(server, {
  connectionStateRecovery: {}
});

app.get('/', (req, res) => {
  res.sendFile(join(__dirname, 'index.html'));
});

const users = new Map();

io.on('connection', async (socket) => {
    users.set(socket.id, socket.handshake.auth.username || 'Anonymous');

    io.emit('user joined', socket.id, users.get(socket.id));

    const sockets = await io.fetchSockets();
    const ids = sockets.map((s) => s.id);
    const usernames = ids.map((id) => users.get(id));

    socket.emit('all online users', ids, usernames);

    socket.on('chat message', (msg, currentTimestamp) => {
        io.except(socket.id).emit('chat message', msg, users.get(socket.id), currentTimestamp);
    });

    socket.on('typing', (isTyping) => {
        socket.broadcast.emit('typing', socket.id, users.get(socket.id), isTyping);
    });

    socket.on('disconnect', () => {
        io.emit('user left', socket.id, users.get(socket.id));
        users.delete(socket.id);
    });
});

server.listen(3000, () => {
  console.log('listening on http://localhost:3000');
});

