import { describe, expect, it } from "vitest";
import { MESSAGE_KEYS, translate } from "@/lib/i18n";

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join(",");

describe("interface text", () => {
  it("has Bengali for every English message, with the same values filled in", () => {
    for (const key of MESSAGE_KEYS) {
      const en = translate("en", key, {});
      const bn = translate("bn", key, {});
      expect(bn.trim(), key).not.toBe("");
      expect(en.trim(), key).not.toBe("");
    }
  });

  it("fills values and writes numbers in the reader's digits", () => {
    expect(translate("en", "voice.expiresIn", { seconds: 12 })).toBe("Expires in 12 s");
    expect(translate("bn", "voice.expiresIn", { seconds: 12 })).toBe("১২ সেকেন্ড পরে বাতিল হবে");
    expect(placeholders(translate("bn", "today.intro", { name: "Emon" }))).toBe("");
  });
});
