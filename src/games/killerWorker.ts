import { generate, type Difficulty } from './killer'

self.onmessage = (e: MessageEvent<Difficulty>) => self.postMessage(generate(e.data))
