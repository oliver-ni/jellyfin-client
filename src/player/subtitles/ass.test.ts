import { describe, expect, it } from 'vitest'
import { adjustAss } from './ass'

const AUTHORED = { scale: 1, lift: 0, font: null, color: null, edge: null }

const script = (...events: string[]) =>
  [
    '[Script Info]',
    'PlayResY: 1000',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, Outline, Shadow, Alignment, MarginL, MarginR, MarginV',
    'Style: Default,Arial,50,2,1,2,10,10,40',
    'Style: Top,Arial,40,2,1,8,10,10,40',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...events,
  ].join('\n')

const line = (text: string, style = 'Default', marginV = 0) =>
  `Dialogue: 0,0:00:01.00,0:00:02.00,${style},,0,0,${marginV},,${text}`

const adjusted = (event: string, scale: number, lift: number, look = {}) =>
  adjustAss(script(event), { ...AUTHORED, scale, lift, ...look })
    .split('\n')
    .at(-1)

describe('adjustAss', () => {
  it('returns the script untouched at the defaults', () => {
    const input = script(line('Hello')).replaceAll('\n', '\r\n')
    expect(adjustAss(input, AUTHORED)).toBe(input)
  })

  it('adds adjusted copies and keeps the authored styles', () => {
    const out = adjustAss(script(), { ...AUTHORED, scale: 1.5, lift: 0.1 })
    expect(out).toContain('Style: Default,Arial,50,2,1,2,10,10,40\n')
    expect(out).toContain('Style: Default (adjusted),Arial,75,3,1.5,2,10,10,140')
    expect(out).toContain('Style: Top (adjusted),Arial,60,3,1.5,8,10,10,40')
  })

  it('moves dialogue to the copy, commas included', () => {
    expect(adjusted(line('Well, hello, you'), 1.5, 0)).toBe(
      line('Well, hello, you', 'Default (adjusted)'),
    )
  })

  it.each([
    '{\\pos(10,20)}Sign',
    '{\\move(1,2,3,4)}Sign',
    '{\\p1}m 0 0',
    '{\\clip(0,0,9,9)}Sign',
    '{\\kf20}La',
  ])('leaves placed line %s alone', (text) =>
    expect(adjusted(line(text), 1.5, 0.1)).toBe(line(text)),
  )

  it('leaves a rarely used style alone unless it looks like the main one', () => {
    const styles = [
      'Style: Hospital,Arial,30,2,0,8,10,10,40',
      'Style: Whisper,Arial,50,2,1,2,10,10,40',
    ].join('\n')
    const input = script(
      ...Array.from({ length: 98 }, () => line('Hello')),
      line('Toto General Hospital', 'Hospital'),
      line('Psst', 'Whisper'),
    ).replace('\n\n[Events]', `\n${styles}\n\n[Events]`)
    const out = adjustAss(input, { ...AUTHORED, scale: 1.5 }).split('\n')
    expect(out.at(-3)).toBe(line('Hello', 'Default (adjusted)'))
    expect(out.at(-2)).toBe(line('Toto General Hospital', 'Hospital'))
    expect(out.at(-1)).toBe(line('Psst', 'Whisper (adjusted)'))
  })

  const withStyles = (styles: string[], ...events: string[]) =>
    adjustAss(script(...events).replace('\n\n[Events]', `\n${styles.join('\n')}\n\n[Events]`), {
      ...AUTHORED,
      scale: 1.5,
    })
  const repeat = (count: number, event: string) => Array.from({ length: count }, () => event)

  it.each(['OP', 'ED2_English', 'railgun_op1 bg', 'OP-ROM', 'Ending-Magia-English', 'SS_Insert'])(
    'leaves lyrics in a style named %s as authored',
    (name) => {
      const lyric = line('And make the sky ring', name)
      const out = withStyles(
        [`Style: ${name},Arial,50,2,0,8,10,10,40`],
        ...repeat(10, line('Hello')),
        ...repeat(20, lyric),
      )
      expect(out.split('\n').slice(-20)).toEqual(repeat(20, lyric))
      expect(out).toContain(line('Hello', 'Default (adjusted)'))
    },
  )

  it.each(['Ed', 'Edward', 'EDWARD', 'OPERATOR', 'Shopkeeper', 'Stop'])(
    'adjusts speech in a style named %s',
    (name) => {
      const out = withStyles(
        [`Style: ${name},Arial,50,2,1,2,10,10,40`],
        ...repeat(10, line('Hello')),
        line('Hi', name),
      )
      expect(out).toContain(line('Hi', `${name} (adjusted)`))
    },
  )

  it('leaves a style in a font of its own alone unless it has a large share of the lines', () => {
    const styles = ['Style: Rosen,Black Rose,50,2,0,8,10,10,40']
    const lyric = line('Dreams and light and song', 'Rosen')
    const few = withStyles(styles, ...repeat(80, line('Hello')), ...repeat(20, lyric))
    expect(few).toContain(lyric)
    const many = withStyles(styles, ...repeat(50, line('Hello')), ...repeat(50, lyric))
    expect(many).not.toContain(lyric)
  })

  it('adjusts a rarely used style named for dialogue', () => {
    const out = withStyles(
      ['Style: Default-Alt,Arial,46,2,0,8,10,10,40'],
      ...repeat(98, line('Hello')),
      line('Screw you!', 'Default-Alt'),
    )
    expect(out).toContain(line('Screw you!', 'Default-Alt (adjusted)'))
  })

  it('scales inline sizes and not percentages', () => {
    expect(adjusted(line('{\\fs40\\fscx90\\bord2}Hi \\fs40'), 1.5, 0)).toBe(
      line('{\\fs60\\fscx90\\bord3}Hi \\fs40', 'Default (adjusted)'),
    )
  })

  it('resets to the adjusted copy of a named style', () => {
    expect(adjusted(line('{\\rTop}Hi{\\r}'), 1.5, 0)).toBe(
      line('{\\rTop (adjusted)}Hi{\\r}', 'Default (adjusted)'),
    )
  })

  it("raises a line's own margin", () => {
    expect(adjusted(line('Hi', 'Default', 70), 1, 0.1)).toBe(line('Hi', 'Default (adjusted)', 170))
  })

  it('keeps top lines in place', () => {
    expect(adjusted(line('{\\an8}Hi'), 1, 0.1)).toBe(line('{\\an8}Hi', 'Default (adjusted)', 40))
    expect(adjusted(line('Hi', 'Top'), 1, 0.1)).toBe(line('Hi', 'Top (adjusted)'))
  })

  it('raises a top style moved to the bottom', () => {
    expect(adjusted(line('{\\an2}Hi', 'Top'), 1, 0.1)).toBe(
      line('{\\an2}Hi', 'Top (adjusted)', 140),
    )
  })

  it('treats an unknown style as Default', () => {
    expect(adjusted(line('Hi', 'Missing'), 1.5, 0)).toBe(line('Hi', 'Default (adjusted)'))
  })

  it('leaves sign styles alone', () => {
    expect(adjusted(line('Case 1', 'sign_title'), 1.5, 0.1)).toBe(line('Case 1', 'sign_title'))
  })

  it('leaves relative sizes alone', () => {
    const text = '{\\fs-2\\fsp-1}Hi{\\fs+2}'
    expect(adjusted(line(text), 2, 0)).toBe(line('{\\fs-2\\fsp-2}Hi{\\fs+2}', 'Default (adjusted)'))
  })

  it('does not take a style named Subtitles for a title', () => {
    const script = '[V4+ Styles]\nFormat: Name, Fontsize\nStyle: Subtitles,20'
    expect(adjustAss(script, { ...AUTHORED, scale: 2 })).toContain('Style: Subtitles (adjusted),40')
  })

  it('sets the edge color SSA scripts read', () => {
    const script = '[V4 Styles]\nFormat: Name, BackColour\nStyle: Default,255'
    expect(adjustAss(script, { ...AUTHORED, edge: 'outline' })).toContain(
      'Style: Default (adjusted),&H00000000',
    )
  })

  it('replaces the font, color and edge', () => {
    const look = {
      font: 'Noto Serif',
      color: '#ffe14d',
      edge: 'outline' as const,
    }
    const styled = adjustAss(
      '[V4+ Styles]\nFormat: Name, Fontname, PrimaryColour, BorderStyle, Outline, Shadow\nStyle: Default,Arial,&H0,3,9,9',
      { ...AUTHORED, ...look },
    )
    expect(styled).toContain('Style: Default (adjusted),Noto Serif,&H004DE1FF,1,1.44,0')
    const text = '{\\fnArial\\c&H0000FF&\\3c&HFF&\\bord4\\blur3\\be1\\i1}Hi{\\c}'
    expect(adjusted(line(text), 1, 0, look)).toBe(line('{\\i1}Hi{}', 'Default (adjusted)'))
  })

  it('turns dialogue too dark for a black edge white', () => {
    const styled = (color: string, look = {}) =>
      adjustAss(`[V4+ Styles]\nFormat: Name, PrimaryColour\nStyle: Default,${color}`, {
        ...AUTHORED,
        edge: 'box',
        ...look,
      })
        .split('\n')
        .at(-1)
    expect(styled('&H4B370001')).toBe('Style: Default (adjusted),&H4BFFFFFF')
    expect(styled('&H00CDFAFF')).toBe('Style: Default (adjusted),&H00CDFAFF')
    expect(styled('&H4B370001', { color: '#ffe14d' })).toBe('Style: Default (adjusted),&H004DE1FF')
    const text = '{\\c &H370001&}Hm{\\c&H00FFFF&}Oh{\\c}'
    expect(adjusted(line(text), 1, 0, { edge: 'box' })).toBe(
      line('{\\c &H00FFFFFF&}Hm{\\c&H00FFFF&}Oh{\\c}', 'Default (adjusted)'),
    )
  })
})
