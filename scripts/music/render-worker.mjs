// Renders one piece in its own thread, for build.mjs.
import { parentPort, workerData } from 'node:worker_threads'
import { PIECES } from './scores.mjs'
import { render } from './synth.mjs'

parentPort.postMessage(render(PIECES[workerData]))
