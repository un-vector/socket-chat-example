const express = require('express');
const { createServer } = require('node:http');
const { join } = require('node:path');
const { Server } = require('socket.io');
const sqlite3 = require('sqlite3');
const { open } = require('sqlite');

async function main() {
    // open the database file
    const db = await open({
      filename: 'chat.db',
      driver: sqlite3.Database
    });
  
    // create our 'messages' table (you can ignore the 'client_offset' column for now)
    await db.exec(`
      CREATE TABLE IF NOT EXISTS messages (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT,
          content TEXT,
          type TEXT check(type IN ('msg', 'notification')),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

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

      io.except(socket.id).emit('user joined', socket.id, users.get(socket.id));

      let res;
      try{
        res = await db.all('SELECT * FROM messages ORDER BY id ASC');
      }catch (error) {
        console.error('Error fetching messages from database:', error);
      }
      socket.emit('get old messages', res);

      const sockets = await io.fetchSockets();
      const ids = sockets.map((s) => s.id);
      const usernames = ids.map((id) => users.get(id));

      socket.emit('all online users', ids, usernames);

      socket.on('chat message', (msg, currentTimestamp) => {
          try{
            const result = db.run('INSERT INTO messages (username, content, type, created_at) VALUES (?, ?, ?, ?)', users.get(socket.id), msg, 'msg', currentTimestamp);
          } catch (error) {
            console.error('Error inserting message into database:', error);
          }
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
}

main();
