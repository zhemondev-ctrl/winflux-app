// Interface text in English and Bengali. Pages inside the signed-in shell read it through
// `useLang()`; rules and database messages stay in their own modules.

export const LANGS = ["en", "bn"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_NAMES: Record<Lang, string> = { en: "English", bn: "বাংলা" };

export function isLang(value: unknown): value is Lang {
  return value === "en" || value === "bn";
}
export function localeOf(lang: Lang): string {
  return lang === "bn" ? "bn-BD" : "en-GB";
}

// [English, Bengali]. `{name}` marks a value filled in by the caller.
const MESSAGES = {
  "nav.today": ["Today", "আজ"],
  "nav.leads": ["Leads", "লিড"],
  "nav.calls": ["Calls", "কল"],
  "nav.intelligence": ["Intelligence", "ইনসাইট"],
  "nav.insights": ["Insights", "ইনসাইট"],
  "nav.command": ["Command Center", "কমান্ড সেন্টার"],
  "nav.commandShort": ["Command", "কমান্ড"],
  "nav.profile": ["My profile", "আমার প্রোফাইল"],
  "nav.roster": ["Team roster", "টিম রোস্টার"],
  "nav.team": ["Call log team", "কল লগ টিম"],
  "nav.files": ["Your files", "আপনার ফাইল"],
  "nav.signOut": ["Sign out", "সাইন আউট"],
  "nav.menu": ["Menu", "মেনু"],
  "nav.main": ["Main", "প্রধান মেনু"],
  "nav.skip": ["Skip to content", "মূল অংশে যান"],
  "nav.language": ["Language", "ভাষা"],

  "stage.new": ["New", "নতুন"],
  "stage.contacted": ["Contacted", "যোগাযোগ হয়েছে"],
  "stage.qualified": ["Qualified", "যোগ্য"],
  "stage.proposal": ["Proposal", "প্রস্তাব"],
  "stage.won": ["Won", "সফল"],
  "stage.lost": ["Lost", "হারানো"],

  "action.call_back": ["Call back", "আবার কল করুন"],
  "action.send_details": ["Send project details", "প্রজেক্টের তথ্য পাঠান"],
  "action.site_visit": ["Arrange site visit", "সাইট ভিজিট ঠিক করুন"],
  "action.meeting": ["Hold meeting", "মিটিং করুন"],
  "action.send_offer": ["Send price offer", "মূল্য প্রস্তাব পাঠান"],
  "action.collect_booking": ["Collect booking money", "বুকিং মানি সংগ্রহ করুন"],
  "action.other": ["Other follow-up", "অন্য ফলো-আপ"],
  "action.follow_up": ["Follow up", "ফলো-আপ"],

  "status.escalated": ["Escalated", "এস্কেলেটেড"],
  "status.overdue": ["Overdue", "সময় পেরিয়েছে"],
  "status.today": ["Due today", "আজ করতে হবে"],
  "status.none": ["No next action", "পরবর্তী কাজ নেই"],
  "status.upcoming": ["Coming up", "সামনে"],

  "today.title": ["Today", "আজকের কাজ"],
  "today.intro": [
    "{name} · your open leads, most urgent first",
    "{name} · আপনার খোলা লিড, জরুরি আগে",
  ],
  "today.loading": ["Loading your leads…", "আপনার লিড লোড হচ্ছে…"],
  "today.loadError": ["Your leads couldn't be loaded.", "আপনার লিড লোড করা যায়নি।"],
  "today.retry": ["Try again", "আবার চেষ্টা করুন"],
  "today.emptyTitle": ["Nothing assigned to you", "আপনাকে কোনো লিড দেওয়া হয়নি"],
  "today.emptyManager": [
    "Assign a lead to yourself from Leads to see it here.",
    "লিড থেকে নিজেকে একটি লিড দিলে এখানে দেখা যাবে।",
  ],
  "today.emptyAgent": [
    "Leads appear here when a manager assigns them to you, or when you add one.",
    "ম্যানেজার আপনাকে লিড দিলে বা আপনি লিড যোগ করলে এখানে দেখা যাবে।",
  ],
  "today.allClear": ["Nothing is late. Keep going.", "কোনো কাজ বাকি নেই। চালিয়ে যান।"],
  "today.group.escalated": [
    "Escalated — more than 24 hours late",
    "এস্কেলেটেড — ২৪ ঘণ্টার বেশি দেরি",
  ],
  "today.group.overdue": ["Overdue", "সময় পেরিয়েছে"],
  "today.group.today": ["Due today", "আজ করতে হবে"],
  "today.group.none": ["No next action — set one now", "পরবর্তী কাজ নেই — এখনই ঠিক করুন"],
  "today.group.upcoming": ["Coming up", "সামনে"],
  "today.call": ["Call {name}", "{name}-কে কল করুন"],
  "today.open": ["Open {name}", "{name} খুলুন"],

  "role.manager": ["Manager", "ম্যানেজার"],
  "role.agent": ["Agent", "এজেন্ট"],

  "profile.title": ["My profile", "আমার প্রোফাইল"],
  "profile.loading": ["Loading your profile…", "প্রোফাইল লোড হচ্ছে…"],
  "profile.photo": ["Profile photo", "প্রোফাইল ছবি"],
  "profile.upload": ["Upload photo", "ছবি আপলোড করুন"],
  "profile.change": ["Change photo", "ছবি বদলান"],
  "profile.remove": ["Remove photo", "ছবি সরান"],
  "profile.photoHint": [
    "JPG, PNG or WebP, up to 2 MB. People in your workspace can see it.",
    "JPG, PNG বা WebP, সর্বোচ্চ ২ MB। আপনার ওয়ার্কস্পেসের সদস্যরা এটি দেখতে পাবেন।",
  ],
  "profile.photoType": ["Choose a JPG, PNG or WebP picture.", "JPG, PNG বা WebP ছবি বেছে নিন।"],
  "profile.photoSize": ["The picture must be 2 MB or smaller.", "ছবি ২ MB বা তার ছোট হতে হবে।"],
  "profile.photoSaved": ["Photo saved.", "ছবি সংরক্ষিত হয়েছে।"],
  "profile.photoRemoved": ["Photo removed.", "ছবি সরানো হয়েছে।"],
  "profile.photoFailed": [
    "The photo couldn't be saved. Try again.",
    "ছবি সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।",
  ],
  "profile.name": ["Name", "নাম"],
  "profile.nameGated": ["Set by your manager.", "ম্যানেজার ঠিক করেছেন।"],
  "profile.role": ["Role", "ভূমিকা"],
  "profile.workspace": ["Workspace", "ওয়ার্কস্পেস"],
  "profile.email": ["Sign-in email", "সাইন-ইন ইমেইল"],
  "profile.loginId": ["Employee login ID", "কর্মী লগইন আইডি"],
  "profile.loginIdNone": ["Not set", "সেট করা নেই"],
  "profile.loginIdHint": [
    "Your manager gives you an ID and a starting PIN in Command Center.",
    "ম্যানেজার কমান্ড সেন্টার থেকে আপনাকে আইডি ও প্রাথমিক পিন দেবেন।",
  ],
  "profile.pinTitle": ["Change PIN", "পিন বদলান"],
  "profile.pinMust": [
    "Your PIN was set by your manager. Choose your own PIN now.",
    "আপনার পিন ম্যানেজার ঠিক করেছেন। এখনই নিজের পিন বেছে নিন।",
  ],
  "profile.pinCurrent": ["Current PIN", "বর্তমান পিন"],
  "profile.pinNew": ["New PIN (6 digits)", "নতুন পিন (৬ সংখ্যা)"],
  "profile.pinSave": ["Save new PIN", "নতুন পিন সংরক্ষণ করুন"],
  "profile.pinSaved": ["Your PIN was changed.", "আপনার পিন বদলানো হয়েছে।"],
  "profile.pinWrong": ["The current PIN is not correct.", "বর্তমান পিন সঠিক নয়।"],
  "profile.pinLocked": [
    "Too many wrong tries. Try again in 15 minutes.",
    "অনেকবার ভুল হয়েছে। ১৫ মিনিট পরে আবার চেষ্টা করুন।",
  ],
  "profile.pinWeak": [
    "Choose 6 digits that are harder to guess and different from the current PIN.",
    "৬ সংখ্যার এমন পিন দিন যা অনুমান করা কঠিন এবং বর্তমান পিন থেকে আলাদা।",
  ],
  "profile.pinFailed": [
    "The PIN couldn't be changed. Try again.",
    "পিন বদলানো যায়নি। আবার চেষ্টা করুন।",
  ],

  "roster.title": ["Team roster", "টিম রোস্টার"],
  "roster.intro": [
    "{org} · who is on the team and when their work was last recorded",
    "{org} · টিমে কারা আছেন এবং শেষ কখন কাজ রেকর্ড হয়েছে",
  ],
  "roster.loading": ["Loading the team…", "টিম লোড হচ্ছে…"],
  "roster.loadError": ["The team couldn't be loaded.", "টিম লোড করা যায়নি।"],
  "roster.checked": [
    "Checked at {time} · refreshes every minute",
    "{time}-এ দেখা হয়েছে · প্রতি মিনিটে হালনাগাদ হয়",
  ],
  "roster.staleData": [
    "This list hasn't refreshed since {time}, so it may be out of date.",
    "{time}-এর পর এই তালিকা হালনাগাদ হয়নি, তাই পুরোনো হতে পারে।",
  ],
  "roster.refresh": ["Refresh", "রিফ্রেশ"],
  "roster.lastWork": ["Last recorded work: {when}", "শেষ রেকর্ড করা কাজ: {when}"],
  "roster.noWork": ["No work recorded in the last 7 days", "গত ৭ দিনে কোনো কাজ রেকর্ড হয়নি"],
  "roster.fresh": ["Recorded work in the last 15 minutes", "গত ১৫ মিনিটে কাজ রেকর্ড হয়েছে"],
  "roster.recent": ["Recorded work in the last 24 hours", "গত ২৪ ঘণ্টায় কাজ রেকর্ড হয়েছে"],
  "roster.stale": ["Nothing recorded for over 24 hours", "২৪ ঘণ্টার বেশি কিছু রেকর্ড হয়নি"],
  "roster.none": ["No record", "কোনো রেকর্ড নেই"],
  "roster.callUnknown": ["On a call: unknown", "কলে আছেন কি না: জানা নেই"],
  "roster.callOn": ["On a call", "কলে আছেন"],
  "roster.callIdle": ["Not on a call", "কলে নেই"],
  "roster.callNote": [
    "No phone is connected to WinFlux, so nobody's live call status is known. It is never guessed from tapping a number, and personal calls and location are not tracked.",
    "WinFlux-এর সাথে কোনো ফোন যুক্ত নেই, তাই কেউ এখন কলে আছেন কি না জানা নেই। নম্বরে চাপ দেওয়া থেকে এটি অনুমান করা হয় না, এবং ব্যক্তিগত কল বা অবস্থান ট্র্যাক করা হয় না।",
  ],
  "roster.partial": [
    "You only see work recorded on leads assigned to you, so teammates' times may be incomplete.",
    "আপনি শুধু আপনার লিডে রেকর্ড করা কাজ দেখেন, তাই সহকর্মীদের সময় অসম্পূর্ণ হতে পারে।",
  ],
  "roster.inactive": ["Inactive", "নিষ্ক্রিয়"],
  "roster.you": ["You", "আপনি"],

  "home.morning": ["Good morning, {name}", "সুপ্রভাত, {name}"],
  "home.afternoon": ["Good afternoon, {name}", "শুভ অপরাহ্ন, {name}"],
  "home.evening": ["Good evening, {name}", "শুভ সন্ধ্যা, {name}"],
  "home.assigned": ["Assigned", "আপনার লিড"],
  "home.done": ["Contacts today", "আজ যোগাযোগ"],
  "home.pending": ["Pending", "বাকি"],
  "home.nextBest": ["Next best action", "এখন যা করবেন"],
  "home.history": ["View history", "ইতিহাস দেখুন"],
  "home.callNow": ["Call customer", "কল করুন"],
  "home.setPlan": [
    "No next action is set. Call and agree the next step.",
    "পরবর্তী কাজ ঠিক করা নেই। কল করে পরের ধাপ ঠিক করুন।",
  ],
  "home.lateBy": ["{status}: {action} · {when}", "{status}: {action} · {when}"],

  "brief.button": ["Get AI guidance", "AI গাইড নিন"],
  "brief.title": ["Before the call", "কলের আগে"],
  "brief.note": [
    "An AI draft from this lead's recorded notes and contacts. The client's name, phone and email are not sent. Check it against what you know.",
    "এই লিডের রেকর্ড করা নোট ও যোগাযোগ থেকে AI-এর খসড়া। ক্লায়েন্টের নাম, ফোন ও ইমেইল পাঠানো হয় না। নিজের জানা তথ্যের সাথে মিলিয়ে নিন।",
  ],
  "brief.loading": ["Preparing the brief…", "গাইড তৈরি হচ্ছে…"],
  "brief.failed": [
    "The brief couldn't be prepared. Try again.",
    "গাইড তৈরি করা যায়নি। আবার চেষ্টা করুন।",
  ],
  "brief.busy": [
    "The AI service is busy or out of credit right now. Try again later.",
    "AI সার্ভিস এখন ব্যস্ত অথবা ক্রেডিট শেষ। পরে আবার চেষ্টা করুন।",
  ],
  "brief.known": ["Already known", "যা জানা আছে"],
  "brief.missing": ["Still to find out", "যা জানা বাকি"],
  "brief.script": ["Suggested opening", "যেভাবে শুরু করতে পারেন"],
  "brief.expected": ["Aim for", "লক্ষ্য"],
  "brief.none": ["Nothing recorded yet.", "এখনও কিছু রেকর্ড নেই।"],

  "voice.title": ["Voice actions", "ভয়েস কমান্ড"],
  "voice.hold": ["Hold to talk", "চেপে ধরে বলুন"],
  "voice.listening": ["Listening… release to send", "শুনছি… ছেড়ে দিলে পাঠানো হবে"],
  "voice.unsupported": [
    "Voice input isn't available in this browser. Type your request instead.",
    "এই ব্রাউজারে ভয়েস ইনপুট নেই। লিখে বলুন।",
  ],
  "voice.micError": [
    "The microphone couldn't be used ({reason}). Type your request instead.",
    "মাইক্রোফোন ব্যবহার করা যায়নি ({reason})। লিখে বলুন।",
  ],
  "voice.micBlocked": [
    "The microphone is not allowed for this site. Allow it in the browser settings, or type your request.",
    "এই সাইটে মাইক্রোফোনের অনুমতি নেই। ব্রাউজারের সেটিংসে অনুমতি দিন, অথবা লিখে বলুন।",
  ],
  "voice.nothingHeard": [
    "Nothing was heard. Try again or type.",
    "কিছু শোনা যায়নি। আবার বলুন বা লিখুন।",
  ],
  "voice.typeLabel": ["Type a request", "লিখে বলুন"],
  "voice.placeholder": ["e.g. what is due today", "যেমন: আজকের কাজ কী"],
  "voice.send": ["Send", "পাঠান"],
  "voice.speak": ["Read replies aloud", "উত্তর পড়ে শোনান"],
  "voice.speakUnavailable": [
    "This device has no voice for this language, so replies are shown as text only.",
    "এই ডিভাইসে এই ভাষার কণ্ঠ নেই, তাই উত্তর শুধু লেখায় দেখানো হবে।",
  ],
  "voice.you": ["You", "আপনি"],
  "voice.app": ["WinFlux", "WinFlux"],
  "voice.hintAgent": [
    "Try: “what is due today”, “what is overdue”.",
    "বলুন: “আজকের কাজ কী”, “কোন কাজ বাকি”।",
  ],
  "voice.hintManager": [
    "Try: “what is due today”, or “assign Rahim to Karim”, then “confirm”.",
    "বলুন: “আজকের কাজ কী”, অথবা “Rahim কে Karim এর কাছে দাও”, তারপর “নিশ্চিত করো”।",
  ],
  "voice.confirm": ["Confirm", "নিশ্চিত করুন"],
  "voice.cancel": ["Cancel", "বাতিল"],
  "voice.expiresIn": ["Expires in {seconds} s", "{seconds} সেকেন্ড পরে বাতিল হবে"],
  "voice.working": ["Assigning…", "অ্যাসাইন হচ্ছে…"],

  "reply.help": [
    "I can read your due and overdue work. Managers can also assign a lead: say “assign <lead> to <person>”.",
    "আমি আপনার আজকের ও বাকি কাজ বলতে পারি। ম্যানেজার লিড দিতে পারেন: বলুন “<লিড> কে <ব্যক্তি> এর কাছে দাও”।",
  ],
  "reply.unknown": [
    "I didn't understand “{text}”. Try “what is due today”.",
    "“{text}” বুঝতে পারিনি। বলুন “আজকের কাজ কী”।",
  ],
  "reply.noLeads": ["You have no open leads assigned to you.", "আপনার কাছে কোনো খোলা লিড নেই।"],
  "reply.dueNone": [
    "Nothing is due today and nothing is overdue.",
    "আজ কোনো কাজ নেই এবং কিছু বাকিও নেই।",
  ],
  "reply.dueSummary": [
    "{today} due today, {overdue} overdue, {escalated} escalated, {none} without a next action.",
    "আজ {today}টি, সময় পেরিয়েছে {overdue}টি, এস্কেলেটেড {escalated}টি, পরবর্তী কাজ ছাড়া {none}টি।",
  ],
  "reply.overdueNone": ["Nothing is overdue.", "কোনো কাজ বাকি নেই।"],
  "reply.overdueSummary": [
    "{overdue} overdue, of which {escalated} escalated.",
    "{overdue}টি কাজের সময় পেরিয়েছে, তার মধ্যে {escalated}টি এস্কেলেটেড।",
  ],
  "reply.first": ["First: {list}.", "প্রথমে: {list}।"],
  "reply.managerOnly": ["Only a manager can assign leads.", "শুধু ম্যানেজার লিড দিতে পারেন।"],
  "reply.leadsNotReady": [
    "The lead list is still loading. Try again in a moment.",
    "লিডের তালিকা এখনও লোড হচ্ছে। একটু পরে আবার বলুন।",
  ],
  "reply.noLead": [
    "No open lead matches “{text}”. Say or type the name as it is saved.",
    "“{text}” নামে কোনো খোলা লিড পাইনি। সংরক্ষিত নামটি বলুন বা লিখুন।",
  ],
  "reply.noMember": [
    "No active team member matches “{text}”.",
    "“{text}” নামে কোনো সক্রিয় সদস্য পাইনি।",
  ],
  "reply.pickLead": [
    "{count} leads match “{text}”. Say the number or tap one.",
    "“{text}” নামে {count}টি লিড আছে। নম্বর বলুন বা একটি বেছে নিন।",
  ],
  "reply.pickMember": [
    "{count} people match “{text}”. Say the number or tap one.",
    "“{text}” নামে {count}জন আছেন। নম্বর বলুন বা একজনকে বেছে নিন।",
  ],
  "reply.already": [
    "{lead} is already assigned to {member}.",
    "{lead} আগে থেকেই {member}-এর কাছে আছে।",
  ],
  "reply.confirmAsk": [
    "Assign {lead} ({phone}) to {member}? Now with {current}. Say “confirm” or tap Confirm within {seconds} seconds.",
    "{lead} ({phone}) কে {member}-এর কাছে দেব? এখন আছে: {current}। {seconds} সেকেন্ডের মধ্যে “নিশ্চিত করো” বলুন বা নিশ্চিত করুন চাপুন।",
  ],
  "reply.unassigned": ["nobody", "কারও কাছে নেই"],
  "reply.nothingPending": [
    "There is nothing waiting to be confirmed.",
    "নিশ্চিত করার মতো কিছু নেই।",
  ],
  "reply.expired": [
    "That request expired and nothing was changed. Say it again.",
    "অনুরোধের সময় শেষ, কিছুই বদলায়নি। আবার বলুন।",
  ],
  "reply.cancelled": ["Cancelled. Nothing was changed.", "বাতিল করা হয়েছে। কিছুই বদলায়নি।"],
  "reply.badChoice": ["Choose a number from the list.", "তালিকা থেকে একটি নম্বর বেছে নিন।"],
  "reply.needConfirm": ["Say “confirm” or “cancel”.", "“নিশ্চিত করো” অথবা “বাতিল” বলুন।"],
  "reply.assigned": [
    "Done. {lead} is now assigned to {member} — checked in the lead's record.",
    "হয়ে গেছে। {lead} এখন {member}-এর কাছে — লিডের রেকর্ডে মিলিয়ে দেখা হয়েছে।",
  ],
  "reply.assignUnverified": [
    "The change was sent, but the lead's record doesn't show {member} yet. Open the lead to check.",
    "পরিবর্তন পাঠানো হয়েছে, কিন্তু লিডের রেকর্ডে এখনও {member} দেখাচ্ছে না। লিডটি খুলে দেখুন।",
  ],
  "reply.assignFailed": ["Not assigned: {reason}", "অ্যাসাইন হয়নি: {reason}"],
} as const satisfies Record<string, readonly [string, string]>;

export type MessageKey = keyof typeof MESSAGES;
export const MESSAGE_KEYS = Object.keys(MESSAGES) as MessageKey[];
export type Vars = Record<string, string | number>;

export function formatNumber(lang: Lang, value: number): string {
  return value.toLocaleString(localeOf(lang));
}

export function translate(lang: Lang, key: MessageKey, vars: Vars = {}): string {
  const text = MESSAGES[key][lang === "bn" ? 1 : 0];
  return text.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = vars[name];
    return typeof value === "number" ? formatNumber(lang, value) : (value ?? "");
  });
}

export function formatWhenIn(lang: Lang, date: Date): string {
  return date.toLocaleString(localeOf(lang), { dateStyle: "medium", timeStyle: "short" });
}

const ACTION_KEYS: Record<string, MessageKey> = {
  call_back: "action.call_back",
  send_details: "action.send_details",
  site_visit: "action.site_visit",
  meeting: "action.meeting",
  send_offer: "action.send_offer",
  collect_booking: "action.collect_booking",
  other: "action.other",
};
export function actionLabel(lang: Lang, action: string): string {
  return translate(lang, ACTION_KEYS[action] ?? "action.follow_up");
}

const STAGE_KEYS: Record<string, MessageKey> = {
  new: "stage.new",
  contacted: "stage.contacted",
  qualified: "stage.qualified",
  proposal: "stage.proposal",
  won: "stage.won",
  lost: "stage.lost",
};
export function stageLabel(lang: Lang, stage: string): string {
  const key = STAGE_KEYS[stage];
  return key ? translate(lang, key) : stage;
}
