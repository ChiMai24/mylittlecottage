// Reads Chi's content files: `## heading` sections holding `field: value`
// lines. A value can run over several lines, up to the next field. Comments
// (<!-- -->) are her instructions and are left out.

export type Section = { title: string; fields: Record<string, string> }

export const withoutComments = (md: string) => md.replace(/<!--[\s\S]*?-->/g, '')

/** The sections of a file, plus the fields above the first heading (`top`). Only names in `known` count as fields. */
export function parseSections(md: string, known: string[]) {
  const top: Section = { title: '', fields: {} }
  const sections: Section[] = []
  let at = top
  let field: string | null = null
  for (const raw of withoutComments(md).split(/\r?\n/)) {
    const line = raw.trim()
    const heading = line.match(/^##\s+(.+)$/)
    if (heading) {
      at = { title: heading[1].trim(), fields: {} }
      sections.push(at)
      field = null
      continue
    }
    if (/^#\s/.test(line)) continue
    const pair = line.match(/^([a-z ]+):\s*(.*)$/i)
    const name = pair?.[1].trim().toLowerCase()
    if (pair && name && known.includes(name)) {
      field = name
      at.fields[name] = pair[2]
    } else if (field) at.fields[field] += `\n${line}`
  }
  for (const s of [top, ...sections]) for (const k of Object.keys(s.fields)) s.fields[k] = s.fields[k].trim()
  return { top, sections }
}
