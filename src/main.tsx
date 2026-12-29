import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow/latin-ext-500.css'
import '@fontsource/barlow/latin-ext-600.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-ext-600.css'
import 'maplibre-gl/dist/maplibre-gl.css'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { startPwa } from './lib/pwa'
import { App } from './ui/App'

startPwa()

createRoot(document.getElementById('root')!).render(<App />)
