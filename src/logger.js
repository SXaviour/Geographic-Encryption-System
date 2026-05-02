'use strict';

const fs   = require('fs');
const path = require('path');
const crypto = require('crypto');

let logFilePath = null;

function setLogPath(dirPath) {
  logFilePath = path.join(dirPath, 'geolock_log.json');
  if (!fs.existsSync(logFilePath)) {
    fs.writeFileSync(logFilePath, '[]', 'utf8');
  }
}

function readLog() {
  if (!logFilePath || !fs.existsSync(logFilePath)) return [];
  try {
    const raw = fs.readFileSync(logFilePath, 'utf8');
    const entries = JSON.parse(raw);
    return entries.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  } catch {
    return [];
  }
}

function appendLog({ filePath }) {
  if (!logFilePath) return;

  const entries = readLog();
  entries.push({
    id:        crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    fileName:  path.basename(filePath),
    filePath,
  });

  // Re-sort and write back
  entries.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  fs.writeFileSync(logFilePath, JSON.stringify(entries, null, 2), 'utf8');
}

module.exports = { setLogPath, appendLog, readLog };
