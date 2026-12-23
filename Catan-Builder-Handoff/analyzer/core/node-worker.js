'use strict';const {parentPort}=require('node:worker_threads');const receive=require('./jobs').serve(m=>parentPort.postMessage(m),f=>setImmediate(f));parentPort.on('message',receive);
