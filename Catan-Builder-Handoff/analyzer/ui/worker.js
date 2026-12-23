'use strict';
const receive=require('../core/jobs').serve(m=>self.postMessage(m));self.onmessage=e=>receive(e.data);
