/** Colours a theme may change. Each is the variable of the same name in src/styles/tokens.css. */
type Colour =
  | 'desktop'
  | 'desktop-deep'
  | 'on-desktop'
  | 'face'
  | 'face-hover'
  | 'field'
  | 'text'
  | 'text-soft'
  | 'link'
  | 'select'
  | 'on-select'
  | 'title'
  | 'title-end'
  | 'on-title'
  | 'terminal'
  | 'on-terminal';

export type Theme = Readonly<Partial<Record<Colour, string>>>;

export function applyTheme(theme: Theme, { style } = document.documentElement): void {
  for (const [name, colour] of Object.entries(theme)) {
    if (!CSS.supports('color', colour))
      throw new Error(`In the theme, "${colour}" is not a colour (${name}).`);
    style.setProperty(`--color-${name}`, colour);
  }
}
