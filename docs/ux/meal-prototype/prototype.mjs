import * as icons from 'lucide-react'
/* Throwaway comparison of direct meal actions and a global add menu. Run node docs/ux/meal-prototype/prototype.mjs */
import { readFileSync, writeFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const font = name =>
  readFileSync(
    'node_modules/@fontsource-variable/' + name + '/files/' + name + '-latin-wght-normal.woff2',
    'base64',
  )
const SYMBOLS =
  'Sparkles PenLine Plus BookOpen ChartNoAxesCombined Scale Salad Coffee Soup Utensils ChevronRight ChevronDown ChevronLeft X RotateCcw Droplets Footprints Repeat2'
    .split(' ')
    .map(name => renderToStaticMarkup(createElement(icons[name], { id: name })))
    .join('')
writeFileSync(
  'meal-prototype.html',
  readFileSync(new URL('./prototype.html', import.meta.url), 'utf8')
    .replace('@icons', SYMBOLS)
    .replace('@figtree', font('figtree'))
    .replace('@fraunces', font('fraunces')),
)
