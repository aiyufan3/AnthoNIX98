import { createHash } from 'node:crypto';

export interface Rule {
  readonly name: string;
  readonly pattern: RegExp;
  /** A match that also fits this is fine, such as a number reserved for fiction. */
  readonly except?: RegExp;
}

export interface Finding {
  readonly where: string;
  readonly rule: string;
}

export const SECRET_RULES: readonly Rule[] = [
  { name: 'secret: sk- key', pattern: /\bsk-[A-Za-z0-9_-]{20,}/ },
  { name: 'secret: GitHub token', pattern: /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,})/ },
  { name: 'secret: AWS key', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'secret: Google key', pattern: /\bAIza[\w-]{35}/ },
  { name: 'secret: Slack token', pattern: /\bxox[abprs]-[\w-]{10,}/ },
  { name: 'secret: Hugging Face token', pattern: /\bhf_[A-Za-z0-9]{30,}/ },
  { name: 'secret: private key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  {
    name: 'secret: assigned literal',
    pattern: /(api[_-]?key|token|secret|password)["'`]?\s*[:=]\s*["'`][\w+/=.-]{16,}["'`]/i,
  },
];

const PERSONAL_RULES: readonly Rule[] = [
  {
    name: 'personal: email address',
    pattern: /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/i,
    except:
      /@(?:(?:[\w-]+\.)*example\.(?:com|org|net)|(?:[\w-]+\.)+(?:example|test|invalid)|users\.noreply\.github\.com|git(?:hub|lab)\.com|bitbucket\.org|\dx\.(?:png|jpe?g|gif|webp|svg))$/i,
  },
  {
    name: 'personal: phone number',
    pattern:
      /\+\d(?:[ .()-]{0,2}\d){8,14}(?!\d)|\btel:[\d ()+.-]{7,}|(?<![\w.-])(?:\(\d{3}\)[ .-]?\d{3}[ .-]\d{4}|\d{3}([.-])\d{3}\1\d{4})(?![\w-])|(?<![\w.])1[3-9]\d{9}(?![\w.])/,
    except: /555\D{0,2}01\d\d$/,
  },
  {
    name: 'personal: home folder path',
    pattern: /(?<!\w)(?:\/Users\/[\w.-]+|\/home\/(?!runner\b)[\w.-]+\/)|[A-Z]:\\+Users\\+[\w.-]+/,
  },
  {
    name: 'embedded media',
    pattern: /data:(?:image|audio|video|font)\/[\w.+-]+;base64,/,
  },
];

const TOOLS =
  'claude|anthropic|copilot|cursor|codex|openai|chatgpt|gemini|devin|kiro|antigravity|windsurf|aider';
const ATTRIBUTION = new RegExp(
  `^\\s*(co-authored-by:.*(${TOOLS})|(assisted|made|generated|written)-(by|with):|.{0,4}generated with \\W*(${TOOLS}))|\\u{1F916}`,
  'imu',
);

const MEDIA =
  /\.(png|jpe?g|gif|webp|avif|ico|cur|bmp|svg|mp3|wav|ogg|m4a|flac|mid|mp4|webm|woff2?|ttf|otf|sf2|pdf)$/i;

const everywhere = (rule: Rule) =>
  new RegExp(rule.pattern.source, `${rule.pattern.flags.replace('g', '')}g`);

const hits = (rule: Rule, text: string) =>
  [...text.matchAll(everywhere(rule))].some(([found]) => !rule.except?.test(found));

const matches = (rules: readonly Rule[], text: string) =>
  rules.filter((rule) => hits(rule, text)).map((rule) => rule.name);

/** A file or tag name with every match blanked, so a finding can name it safely. */
export function safeName(name: string, extra: readonly Rule[]): string {
  return [...SECRET_RULES, ...PERSONAL_RULES, ...extra].reduce(
    (safe, rule) => (hits(rule, safe) ? safe.replace(everywhere(rule), '***') : safe),
    name,
  );
}

/** Line by line, so a finding says where it is without repeating what was found. */
export function scanText(where: string, text: string, extra: readonly Rule[] = []): Finding[] {
  const rules = [...SECRET_RULES, ...PERSONAL_RULES, ...extra];
  return text
    .split('\n')
    .flatMap((line, i) =>
      matches(rules, line).map((rule) => ({ where: `${where}:${i + 1}`, rule })),
    );
}

export const findSecrets = (text: string) => matches(SECRET_RULES, text);

export const hasAttribution = (message: string) => ATTRIBUTION.test(message);

/** A private list kept outside the repository: one text per line, or `re:` and a pattern. */
export function parseDenylist(source: string): Rule[] {
  return source
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line, i) => {
      const name = `private list entry ${i + 1}`;
      if (!line.startsWith('re:'))
        return { name, pattern: new RegExp(line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') };
      try {
        return { name, pattern: new RegExp(line.slice(3), 'i') };
      } catch {
        throw new Error(`${name} is not a valid pattern`);
      }
    });
}

export const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

export const isBinary = (data: Uint8Array) => data.subarray(0, 8000).includes(0);

export const isMedia = (path: string, data: Uint8Array) => MEDIA.test(path) || isBinary(data);

export interface Asset {
  readonly path: string;
  readonly sha256: string;
  readonly origin: string;
  readonly license: string;
}

/** Media passes only as the exact bytes listed, with an origin and a licence. */
export function checkAsset(where: string, data: Uint8Array, assets: readonly Asset[]): Finding[] {
  const listed = assets.find((asset) => asset.sha256 === sha256(data));
  if (listed?.origin && listed.license) return [];
  return [{ where, rule: 'media not listed in assets.json' }];
}
