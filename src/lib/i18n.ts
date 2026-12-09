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
  "nav.back": ["Back", "ফিরে যান"],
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

  "role.manager": ["Operator", "অপারেটর"],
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
  "email.show": ["Show email address", "ইমেইল ঠিকানা দেখান"],
  "email.hide": ["Hide email address", "ইমেইল ঠিকানা লুকান"],
  "profile.loginId": ["Employee login ID", "কর্মী লগইন আইডি"],
  "profile.loginIdNone": ["Not set", "সেট করা নেই"],
  "profile.loginIdHint": [
    "Your manager gives you an ID and a starting PIN in Command Center.",
    "ম্যানেজার কমান্ড সেন্টার থেকে আপনাকে আইডি ও প্রাথমিক পিন দেবেন।",
  ],
  "profile.pinTitle": ["Change PIN", "পিন বদলান"],
  "profile.pinMust": [
    "Your PIN was set by your manager. Choose your own PIN now: the starting PIN stops working 24 hours after it was set.",
    "আপনার পিন ম্যানেজার ঠিক করেছেন। এখনই নিজের পিন বেছে নিন: প্রাথমিক পিন সেট করার ২৪ ঘণ্টা পরে আর কাজ করবে না।",
  ],
  "profile.pinExpired": [
    "The starting PIN is more than 24 hours old and no longer works. Ask your manager for a new one.",
    "প্রাথমিক পিনের ২৪ ঘণ্টা পার হয়ে গেছে, এটি আর কাজ করবে না। ম্যানেজারের কাছ থেকে নতুন পিন নিন।",
  ],
  "profile.pinSessionEnded": [
    "Your PIN was reset. Sign out and sign in again with the new PIN.",
    "আপনার পিন রিসেট করা হয়েছে। সাইন আউট করে নতুন পিন দিয়ে আবার সাইন ইন করুন।",
  ],
  "pinGate.title": ["Choose your own PIN to continue", "চালিয়ে যেতে নিজের পিন বেছে নিন"],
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
    'A person\'s live call status is shown only when their own phone reports it to WinFlux; otherwise it reads "unknown". It is never guessed from tapping a number, and personal calls and location are not tracked.',
    'কেউ কলে আছেন কি না তখনই দেখানো হয়, যখন তাঁর নিজের ফোন WinFlux-কে তা জানায়; না হলে "জানা নেই" দেখায়। নম্বরে চাপ দেওয়া থেকে এটি অনুমান করা হয় না, এবং ব্যক্তিগত কল বা অবস্থান ট্র্যাক করা হয় না।',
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
  "call.title": ["On a call with a client?", "ক্লায়েন্টের সাথে কলে আছেন?"],
  "call.hint": [
    "Tap Start when the call begins and End when it finishes, so your operator sees it live.",
    "কল শুরু হলে শুরু চাপুন, শেষ হলে শেষ চাপুন — অপারেটর তখন তা সরাসরি দেখতে পাবেন।",
  ],
  "call.start": ["Start call", "কল শুরু"],
  "call.end": ["End call", "কল শেষ"],
  "call.onNow": ["You are marked as on a call", "আপনাকে কলে আছেন দেখানো হচ্ছে"],
  "call.failed": [
    "That didn't save. Check your connection and try again.",
    "সংরক্ষণ হয়নি। সংযোগ দেখে আবার চেষ্টা করুন।",
  ],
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
  "channel.call": ["Phone call", "ফোন কল"],
  "channel.message": ["Message", "মেসেজ"],
  "channel.meeting": ["Meeting", "মিটিং"],
  "channel.site_visit": ["Site visit", "সাইট ভিজিট"],

  "result.connected": ["Connected", "কথা হয়েছে"],
  "result.no_answer": ["No answer", "ধরেননি"],
  "result.phone_off": ["Phone off", "ফোন বন্ধ"],
  "result.callback": ["Callback", "পরে কল করতে বলেছেন"],
  "result.not_interested": ["Not interested", "আগ্রহী নন"],
  "result.wrong_number": ["Wrong number", "ভুল নম্বর"],
  "result.do_not_contact": ["Do not contact", "যোগাযোগ নিষেধ"],

  "reason.price": ["Price or budget", "দাম বা বাজেট"],
  "reason.location": ["Location", "লোকেশন"],
  "reason.size": ["Flat size", "ফ্ল্যাটের আকার"],
  "reason.timing": ["Not buying now", "এখন কিনবেন না"],
  "reason.bought_elsewhere": ["Bought elsewhere", "অন্য জায়গায় কিনেছেন"],
  "reason.other": ["Other reason", "অন্য কারণ"],
  "reason.unknown": ["Reason not known", "কারণ জানা যায়নি"],

  "report.button": ["Report", "রিপোর্ট দিন"],
  "report.buttonFor": ["Report on {name}", "{name}-এর রিপোর্ট দিন"],
  "report.title": ["After-call report", "কল-পরবর্তী রিপোর্ট"],
  "report.intro": ["What happened, and what happens next.", "কী হলো, আর এরপর কী হবে।"],
  "report.channel": ["How did you contact the client?", "কীভাবে যোগাযোগ করেছেন?"],
  "report.result": ["What happened?", "কী হয়েছে?"],
  "report.progress": ["Did the sale move forward?", "বিক্রি কি এগিয়েছে?"],
  "report.progressYes": ["Yes, it moved forward", "হ্যাঁ, এগিয়েছে"],
  "report.progressNo": ["No progress", "না, এগোয়নি"],
  "report.stage": ["Stage after this contact", "এই যোগাযোগের পর ধাপ"],
  "report.note": ["What was discussed?", "কী কথা হয়েছে?"],
  "report.noteSaid": ["What did the client say?", "ক্লায়েন্ট কী বলেছেন?"],
  "report.noteOptional": ["Note (optional)", "নোট (ঐচ্ছিক)"],
  "report.reason": ["Why is the client not interested?", "ক্লায়েন্ট কেন আগ্রহী নন?"],
  "report.verify": [
    "Someone answered and said this is not the client's number.",
    "কেউ ফোন ধরে বলেছেন এটি ক্লায়েন্টের নম্বর নয়।",
  ],
  "report.verifyHint": [
    "If the phone was switched off or nobody answered, choose “Phone off” or “No answer” instead. A wrong number closes the lead.",
    "ফোন বন্ধ থাকলে বা কেউ না ধরলে “ফোন বন্ধ” বা “ধরেননি” বেছে নিন। ভুল নম্বর দিলে লিডটি বন্ধ হয়ে যায়।",
  ],
  "report.callbackWhen": ["When did the client ask you to call?", "ক্লায়েন্ট কখন কল করতে বলেছেন?"],
  "report.next": ["Next action", "পরবর্তী কাজ"],
  "report.nextWhat": ["What must happen next?", "এরপর কী করতে হবে?"],
  "report.choose": ["Choose…", "বেছে নিন…"],
  "report.deadline": ["Deadline", "শেষ সময়"],
  "report.nextHint": [
    "Responsible: {owner}. Within {days} days. More than {hours} hours late, it goes to the manager.",
    "দায়িত্বে: {owner}। {days} দিনের মধ্যে। {hours} ঘণ্টার বেশি দেরি হলে ম্যানেজারের কাছে যাবে।",
  ],
  "report.closesLost": [
    "This closes the lead as lost. No next action is needed.",
    "এতে লিডটি “হারানো” হিসেবে বন্ধ হবে। পরবর্তী কাজ লাগবে না।",
  ],
  "report.closesDnc": [
    "This closes the lead and blocks all further contact until a manager allows it again.",
    "এতে লিডটি বন্ধ হবে এবং ম্যানেজার আবার অনুমতি না দেওয়া পর্যন্ত সব যোগাযোগ বন্ধ থাকবে।",
  ],
  "report.closesStage": [
    "A won or lost lead needs no next action.",
    "সফল বা হারানো লিডের পরবর্তী কাজ লাগে না।",
  ],
  "report.save": ["Save report", "রিপোর্ট সংরক্ষণ করুন"],
  "report.saving": ["Saving…", "সংরক্ষণ হচ্ছে…"],
  "report.saved": ["Report saved.", "রিপোর্ট সংরক্ষণ হয়েছে।"],
  "report.alreadySaved": [
    "This report was already saved. It was not saved twice.",
    "এই রিপোর্ট আগেই সংরক্ষণ হয়েছে। দুইবার সংরক্ষণ হয়নি।",
  ],
  "report.moved": ["Sale moved forward", "বিক্রি এগিয়েছে"],
  "report.lostBecause": ["Lost: {reason}", "হারানো: {reason}"],

  "problem.callOnly": [
    "“Phone off” and “Wrong number” are only for phone calls.",
    "“ফোন বন্ধ” ও “ভুল নম্বর” শুধু ফোন কলের জন্য।",
  ],
  "problem.noteRequired": [
    "Write a short note. Without it, nobody will know later what was said.",
    "ছোট একটি নোট লিখুন। না লিখলে পরে কেউ জানবে না কী কথা হয়েছিল।",
  ],
  "problem.noteTooLong": [
    "The note is too long (2000 characters at most).",
    "নোটটি বেশি বড় (সর্বোচ্চ ২০০০ অক্ষর)।",
  ],
  "problem.reasonRequired": [
    "Choose the reason, or “Reason not known”.",
    "কারণ বেছে নিন, অথবা “কারণ জানা যায়নি”।",
  ],
  "problem.verifyWrongNumber": [
    "Tick this only if someone answered and said it is the wrong number. Otherwise choose “Phone off” or “No answer”.",
    "কেউ ফোন ধরে ভুল নম্বর বললে তবেই টিক দিন। না হলে “ফোন বন্ধ” বা “ধরেননি” বেছে নিন।",
  ],
  "problem.nextActionRequired": ["Choose the next action.", "পরবর্তী কাজ বেছে নিন।"],
  "problem.deadlineRequired": [
    "Choose when the next action must be done.",
    "পরবর্তী কাজ কখন করতে হবে তা দিন।",
  ],
  "problem.callbackTimeRequired": [
    "Enter the date and time the client asked for.",
    "ক্লায়েন্ট যে তারিখ ও সময় বলেছেন তা দিন।",
  ],
  "problem.deadlinePast": ["The time must be in the future.", "সময়টি ভবিষ্যতের হতে হবে।"],
  "problem.deadlineTooFar": [
    "The time must be within {days} days.",
    "সময়টি {days} দিনের মধ্যে হতে হবে।",
  ],

  "error.not_a_member": [
    "You don't have access to a workspace.",
    "আপনার কোনো ওয়ার্কস্পেসে প্রবেশাধিকার নেই।",
  ],
  "error.invalid_phone": ["That phone number isn't valid.", "ফোন নম্বরটি সঠিক নয়।"],
  "error.invalid_lead": ["Some of the lead's details aren't valid.", "লিডের কিছু তথ্য সঠিক নয়।"],
  "error.duplicate_lead": [
    "A lead with this phone number already exists in your workspace.",
    "এই ফোন নম্বরের লিড আপনার ওয়ার্কস্পেসে আগে থেকেই আছে।",
  ],
  "error.lead_not_found": [
    "This lead doesn't exist or isn't assigned to you.",
    "এই লিডটি নেই অথবা আপনাকে দেওয়া হয়নি।",
  ],
  "error.manager_only": ["Only a manager can do this.", "শুধু ম্যানেজার এটি করতে পারেন।"],
  "error.invalid_assignee": [
    "That person isn't an active member of your workspace.",
    "এই ব্যক্তি আপনার ওয়ার্কস্পেসের সক্রিয় সদস্য নন।",
  ],
  "error.reopen_manager_only": [
    "Only a manager can reopen a won or lost lead.",
    "সফল বা হারানো লিড শুধু ম্যানেজার আবার খুলতে পারেন।",
  ],
  "error.lead_closed": [
    "This lead is closed, so the report can't be saved.",
    "লিডটি বন্ধ, তাই রিপোর্ট সংরক্ষণ করা যাবে না।",
  ],
  "error.summary_required": [
    "Write a short note about what was said.",
    "কী কথা হয়েছে তা নিয়ে ছোট একটি নোট লিখুন।",
  ],
  "error.next_action_required": [
    "Set the next action and a deadline within 14 days.",
    "পরবর্তী কাজ ও ১৪ দিনের মধ্যে একটি শেষ সময় দিন।",
  ],
  "error.do_not_contact": [
    "This client asked not to be contacted. Only a manager can allow contact again.",
    "এই ক্লায়েন্ট যোগাযোগ করতে নিষেধ করেছেন। শুধু ম্যানেজার আবার অনুমতি দিতে পারেন।",
  ],
  "error.wrong_number_unverified": [
    "Confirm that someone answered and said it is the wrong number; otherwise choose “Phone off” or “No answer”.",
    "কেউ ফোন ধরে ভুল নম্বর বলেছেন তা নিশ্চিত করুন; না হলে “ফোন বন্ধ” বা “ধরেননি” বেছে নিন।",
  ],
  "error.reason_required": [
    "Choose why the client is not interested, or that the reason is not known.",
    "ক্লায়েন্ট কেন আগ্রহী নন তা বেছে নিন, অথবা কারণ জানা যায়নি বলুন।",
  ],
  "error.duplicate_report": [
    "You saved the same report a moment ago, so it was not saved again.",
    "একই রিপোর্ট একটু আগে সংরক্ষণ করেছেন, তাই আবার সংরক্ষণ হয়নি।",
  ],
  "error.invalid_activity": [
    "Some of the report's details aren't valid.",
    "রিপোর্টের কিছু তথ্য সঠিক নয়।",
  ],
  "error.failed": ["That didn't work. Please try again.", "কাজটি হয়নি। আবার চেষ্টা করুন।"],

  "dnc.title": ["Do not contact", "যোগাযোগ নিষেধ"],
  "dnc.body": [
    "The client asked not to be contacted. Calling and new reports are blocked.",
    "ক্লায়েন্ট যোগাযোগ করতে নিষেধ করেছেন। কল ও নতুন রিপোর্ট বন্ধ আছে।",
  ],
  "dnc.allow": ["Allow contact again", "আবার যোগাযোগের অনুমতি দিন"],
  "dnc.confirmTitle": [
    "Allow contact with this client again?",
    "এই ক্লায়েন্টের সাথে আবার যোগাযোগের অনুমতি দেবেন?",
  ],
  "dnc.confirmBody": [
    "Do this only if the client has agreed to be contacted. The change is recorded in the lead's history; the lead stays lost until you reopen it.",
    "ক্লায়েন্ট রাজি হলে তবেই এটি করুন। পরিবর্তনটি লিডের ইতিহাসে লেখা থাকবে; আপনি আবার না খোলা পর্যন্ত লিডটি “হারানো” থাকবে।",
  ],
  "dnc.cancel": ["Cancel", "বাতিল"],
  "dnc.allowed": ["Contact is allowed again.", "আবার যোগাযোগের অনুমতি দেওয়া হয়েছে।"],
  "ops.title": ["Operational plan", "কাজের পরিকল্পনা"],
  "ops.intro": [
    "Suggestions worked out by fixed rules from your lead records. Nothing is changed, assigned or sent to a client from here.",
    "আপনার লিডের রেকর্ড থেকে নির্দিষ্ট নিয়মে তৈরি পরামর্শ। এখান থেকে কিছুই বদলানো, বরাদ্দ করা বা ক্লায়েন্টকে পাঠানো হয় না।",
  ],
  "ops.steps": ["How this plan is made", "এই পরিকল্পনা যেভাবে তৈরি হয়"],
  "ops.step.observe": ["Observe", "দেখা"],
  "ops.step.diagnose": ["Diagnose", "সমস্যা চিহ্নিত"],
  "ops.step.prioritize": ["Prioritize", "অগ্রাধিকার"],
  "ops.step.plan": ["Plan", "পরিকল্পনা"],
  "ops.step.service": ["Service", "সহায়তা"],
  "ops.step.solution": ["Solution", "সমাধান"],
  "ops.count.open": ["Open leads checked", "যাচাই করা খোলা লিড"],
  "ops.count.review": ["Need review", "রিভিউ দরকার"],
  "ops.count.onTrack": ["On track", "ঠিক পথে"],
  "ops.count.closed": ["Closed, left out", "বন্ধ, বাদ দেওয়া"],
  "ops.held": [
    "{count} marked “do not contact” left out: no contact is suggested for them.",
    "“যোগাযোগ নয়” চিহ্নিত {count}টি লিড বাদ: এদের জন্য যোগাযোগের পরামর্শ দেওয়া হয় না।",
  ],
  "ops.readAt": ["Records read at {when}", "রেকর্ড পড়া হয়েছে: {when}"],
  "ops.scopeAgent": ["Only leads assigned to you.", "শুধু আপনাকে দেওয়া লিড।"],
  "ops.scopeManager": ["Leads across your workspace.", "আপনার ওয়ার্কস্পেসের সব লিড।"],
  "ops.partial": [
    "Partial data: {loaded} of {total} leads were read (the most recently changed). The rest are not in this plan.",
    "আংশিক তথ্য: {total}টির মধ্যে {loaded}টি লিড পড়া হয়েছে (সর্বশেষ পরিবর্তিত)। বাকিগুলো এই পরিকল্পনায় নেই।",
  ],
  "ops.loading": ["Working out the plan from your leads…", "আপনার লিড থেকে পরিকল্পনা তৈরি হচ্ছে…"],
  "ops.error": [
    "The plan couldn't be made because the leads didn't load.",
    "লিড লোড না হওয়ায় পরিকল্পনা তৈরি করা যায়নি।",
  ],
  "ops.errorHint": [
    "Nothing was changed. Check your connection and try again.",
    "কিছুই বদলানো হয়নি। সংযোগ দেখে আবার চেষ্টা করুন।",
  ],
  "ops.retry": ["Try again", "আবার চেষ্টা করুন"],
  "ops.emptyNone": ["No open leads to review", "রিভিউ করার মতো খোলা লিড নেই"],
  "ops.emptyNoneHint": [
    "The plan appears once there are open leads in the records read here.",
    "এখানে পড়া রেকর্ডে খোলা লিড থাকলে পরিকল্পনা দেখা যাবে।",
  ],
  "ops.emptyClear": ["Nothing needs review right now", "এখন কিছু রিভিউ করার নেই"],
  "ops.emptyClearHint": [
    "Every open lead read here has an owner and a next action on time.",
    "এখানে পড়া প্রতিটি খোলা লিডের দায়িত্বপ্রাপ্ত ব্যক্তি ও সময়মতো পরবর্তী কাজ আছে।",
  ],
  "ops.unnamed": ["Unnamed lead", "নামহীন লিড"],
  "ops.issue.invalid_data": ["Record needs checking", "রেকর্ড যাচাই দরকার"],
  "ops.issue.unassigned": ["No owner", "দায়িত্বে কেউ নেই"],
  "ops.issue.inactive_owner": ["Owner is not active", "দায়িত্বপ্রাপ্ত ব্যক্তি সক্রিয় নন"],
  "ops.issue.escalated": ["More than 24 hours late", "২৪ ঘণ্টার বেশি দেরি"],
  "ops.issue.missing_action": ["No next action", "পরবর্তী কাজ নেই"],
  "ops.issue.overdue": ["Past its deadline", "সময় পেরিয়ে গেছে"],
  "ops.issue.stalled": ["No contact for {days} days", "{days} দিন যোগাযোগ নেই"],
  "ops.issue.due_today": ["Due today", "আজ করতে হবে"],
  "ops.service.invalid_data": ["Data quality check", "তথ্যের মান যাচাই"],
  "ops.service.unassigned": ["Allocation review", "বরাদ্দ রিভিউ"],
  "ops.service.inactive_owner": ["Reassignment review", "পুনর্বরাদ্দ রিভিউ"],
  "ops.service.escalated": ["Escalation support", "এসকেলেশন সহায়তা"],
  "ops.service.missing_action": ["Follow-up planning", "ফলো-আপ পরিকল্পনা"],
  "ops.service.overdue": ["Deadline recovery", "সময়সীমা পুনরুদ্ধার"],
  "ops.service.stalled": ["Opportunity review", "সুযোগ রিভিউ"],
  "ops.service.due_today": ["Help to finish today", "আজ শেষ করতে সহায়তা"],
  "ops.solution.invalid_data": [
    "Open the lead and correct the record before anyone contacts the client.",
    "ক্লায়েন্টের সঙ্গে যোগাযোগের আগে লিড খুলে রেকর্ড ঠিক করুন।",
  ],
  "ops.solution.unassigned": [
    "Choose an active agent on the lead page. The lead stays unassigned until a manager confirms.",
    "লিডের পাতায় একজন সক্রিয় এজেন্ট বেছে নিন। ম্যানেজার নিশ্চিত না করা পর্যন্ত লিডটি বরাদ্দহীন থাকবে।",
  ],
  "ops.solution.inactive_owner": [
    "The current owner is no longer active. Reassign on the lead page; nothing moves until a manager confirms.",
    "বর্তমান দায়িত্বপ্রাপ্ত ব্যক্তি আর সক্রিয় নন। লিডের পাতায় পুনর্বরাদ্দ করুন; ম্যানেজার নিশ্চিত না করলে কিছু বদলাবে না।",
  ],
  "ops.solution.escalated": [
    "Review the missed deadline with the owner and agree a recovery step: {action}.",
    "দায়িত্বপ্রাপ্ত ব্যক্তির সঙ্গে পেরিয়ে যাওয়া সময়সীমা দেখে পুনরুদ্ধারের ধাপ ঠিক করুন: {action}।",
  ],
  "ops.solution.missing_action": [
    "Read the history, then save an after-call report with a next action and deadline.",
    "ইতিহাস দেখে পরবর্তী কাজ ও সময়সীমাসহ কল-পরবর্তী রিপোর্ট সেভ করুন।",
  ],
  "ops.solution.overdue": [
    "Do the agreed action and report it before it is escalated: {action}.",
    "এসকেলেট হওয়ার আগে ঠিক করা কাজটি করে রিপোর্ট দিন: {action}।",
  ],
  "ops.solution.stalled": [
    "Check the last recorded contact and whether the planned step still fits: {action}.",
    "শেষ রেকর্ড করা যোগাযোগ দেখুন এবং পরিকল্পিত ধাপটি এখনো ঠিক আছে কি না যাচাই করুন: {action}।",
  ],
  "ops.solution.due_today": [
    "Do the scheduled action today and save the after-call report: {action}.",
    "নির্ধারিত কাজটি আজ করে কল-পরবর্তী রিপোর্ট সেভ করুন: {action}।",
  ],
  "ops.flag.invalid_stage": ["Unknown stage", "অজানা ধাপ"],
  "ops.flag.missing_name": ["Name missing", "নাম নেই"],
  "ops.flag.invalid_deadline": ["Deadline unreadable", "সময়সীমা পড়া যায় না"],
  "ops.flag.invalid_action": ["Unknown next action", "অজানা পরবর্তী কাজ"],
  "ops.flag.invalid_dates": ["Dates unreadable", "তারিখ পড়া যায় না"],
  "ops.owner": ["Owner: {name}", "দায়িত্বে: {name}"],
  "ops.ownerNone": ["Owner: nobody yet", "দায়িত্বে: এখনো কেউ নেই"],
  "ops.ownerYou": ["you", "আপনি"],
  "ops.ownerUnknown": ["a member not on the active list", "সক্রিয় তালিকায় নেই এমন সদস্য"],
  "ops.reviewBy": ["Suggested review by {when}", "প্রস্তাবিত রিভিউ: {when}-এর মধ্যে"],
  "ops.reviewNote": [
    "Review times are suggestions only; they are not saved as the lead's deadline.",
    "রিভিউয়ের সময় শুধু পরামর্শ; লিডের সময়সীমা হিসেবে সেভ হয় না।",
  ],
  "ops.approval": ["Needs manager approval", "ম্যানেজারের অনুমোদন দরকার"],
  "ops.observed": ["Record shows:", "রেকর্ডে আছে:"],
  "ops.fact.deadline": ["deadline {when}", "সময়সীমা {when}"],
  "ops.fact.noDeadline": ["no deadline", "সময়সীমা নেই"],
  "ops.fact.lastContact": ["last activity {when}", "শেষ কার্যক্রম {when}"],
  "ops.fact.noContact": ["no activity recorded", "কোনো কার্যক্রম রেকর্ড নেই"],
  "ops.open.assign": ["Open lead to assign", "বরাদ্দ করতে লিড খুলুন"],
  "ops.open.fix": ["Open lead to correct", "ঠিক করতে লিড খুলুন"],
  "ops.open.report": ["Open lead and report", "লিড খুলে রিপোর্ট দিন"],
  "ops.showAll": ["Show all {count}", "সব {count}টি দেখুন"],
  "ops.showing": [
    "Showing the first {shown} of {count}, most urgent first.",
    "{count}টির মধ্যে প্রথম {shown}টি দেখানো হচ্ছে, সবচেয়ে জরুরি আগে।",
  ],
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
