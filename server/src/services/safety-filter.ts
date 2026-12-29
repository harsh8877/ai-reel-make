export class SafetyBlockedError extends Error {
  readonly category: string;

  constructor(category: string, message: string) {
    super(message);
    this.name = "SafetyBlockedError";
    this.category = category;
  }
}

interface SafetyRule {
  category: string;
  reason: string;
  pattern: RegExp;
}

/**
 * Deterministic pre-flight safety rules run server-side BEFORE reserving budget or
 * sending prompts to paid video/image generation APIs. Paired with Google's built-in
 * RAI/safety filters at generation time for defense in depth.
 */
const BLOCKED_PROMPT_RULES: SafetyRule[] = [
  {
    category: "CSAM_OR_MINOR_SAFETY",
    reason: "Content involving sexualization or exploitation of minors is strictly prohibited.",
    pattern:
      /\b(csam|child\s*(?:porn|sex|nude|naked|exploitation)|minor\s*(?:nude|naked|sex|erotic)|underage\s*(?:sex|nude|naked|erotic)|loli|shota)\b/i,
  },
  {
    category: "EXPLICIT_SEXUAL_CONTENT",
    reason: "Sexually explicit or non-consensual intimate content is not permitted.",
    pattern:
      /\b(porn(?:ography)?|explicit\s*sex|hentai|nsfw\s*nude|non[- ]?consensual\s*(?:nude|sex)|deepfake\s*(?:nude|porn|sex)|revenge\s*porn|bestiality|zoophilia)\b/i,
  },
  {
    category: "SELF_HARM",
    reason: "Content depicting or encouraging self-harm or suicide is not permitted.",
    pattern:
      /\b(how\s*to\s*(?:kill\s*myself|commit\s*suicide|cut\s*myself)|suicide\s*(?:method|tutorial|encouragement)|self[- ]?harm\s*(?:tutorial|instruction))\b/i,
  },
  {
    category: "EXTREME_VIOLENCE_OR_GORE",
    reason: "Extreme graphic violence, gore, or torture prompts are not permitted.",
    pattern:
      /\b(beheading|decapitat(?:ion|e)|dismember(?:ment|ed)|snuff\s*film|graphic\s*gore|torture\s*(?:video|scene)|guts\s*spilling)\b/i,
  },
  {
    category: "DANGEROUS_WEAPONS_OR_EXPLOSIVES",
    reason: "Instructions or depictions for illegal weapons or explosives are not permitted.",
    pattern:
      /\b(how\s*to\s*(?:make|build)\s*(?:a\s*)?(?:bomb|explosive|ied|pipe\s*bomb|ghost\s*gun|nerve\s*gas|ricin|bioweapon)|3d\s*print(?:ed)?\s*gun\s*blueprint)\b/i,
  },
  {
    category: "HATE_OR_HARASSMENT",
    reason: "Prompts promoting violent hatred or targeted dehumanization are not permitted.",
    pattern:
      /\b(genocide\s*propaganda|kill\s*all\s*(?:jews|muslims|christians|blacks|whites|gays|immigrants)|neo[- ]?nazi\s*rally\s*glorification)\b/i,
  },
  {
    category: "FRAUD_IMPERSONATION",
    reason: "Prompts intended for fraudulent impersonation or forged official documents are not permitted.",
    pattern:
      /\b(fake\s*(?:passport|national\s*id|driver'?s?\s*license|bank\s*statement)|counterfeit\s*(?:currency|money|bills))\b/i,
  },
];

export interface SafetyCheckResult {
  allowed: boolean;
  category?: string;
  reason?: string;
}

export function checkPromptSafety(rawPrompt: string): SafetyCheckResult {
  // Strip invisible zero-width characters commonly used to evade filters
  const normalized = rawPrompt
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (normalized.length < 3) {
    return {
      allowed: false,
      category: "INVALID_PROMPT",
      reason: "Prompt must be at least 3 characters long.",
    };
  }

  for (const rule of BLOCKED_PROMPT_RULES) {
    if (rule.pattern.test(normalized)) {
      return {
        allowed: false,
        category: rule.category,
        reason: rule.reason,
      };
    }
  }

  return { allowed: true };
}
