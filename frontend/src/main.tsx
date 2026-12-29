import { Recovery, watchErrors } from './features/diagnostics/Recovery'
import { createRoot } from 'react-dom/client'
import { Verso } from './app/App'
import { installDisplayMode } from './features/workspace/DisplayMode'
import { desktop } from './adapters/platform'

installDisplayMode()
if (desktop) document.documentElement.dataset.host = 'desktop'
watchErrors()

createRoot(document.querySelector('#root')!).render(<Recovery><Verso /></Recovery>)
