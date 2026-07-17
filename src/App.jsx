import {
  CalendarDays,
  BookMarked,
  BookOpenCheck,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  Compass,
  Home,
  NotebookPen,
  Plus,
  PiggyBank,
  RotateCcw,
  Shirt,
  Sparkles,
  Soup,
  Sprout,
  Store,
  Trash2,
  Utensils,
  UsersRound,
  WandSparkles,
  WalletCards,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

const STORE_KEY = "unifix.food.stores.v1";
const LAST_EATEN_KEY = "unifix.food.lastEaten.v1";
const ASSIGNMENT_KEY = "unifix.assignments.v1";
const ATTENDANCE_KEY = "unifix.attendance.v1";
const BUDGET_KEY = "unifix.budget.v1";
const GROUP_KEY = "unifix.group.v1";
const USER_NICKNAME = "\u8607\u8607";
const deprecatedStarterStoreNames = new Set(["圖書館早餐吧"]);

const starterStores = [
  { id: 1, name: "校門口雞腿便當", type: "便當", price: 95, location: "校門口", preference: 86, recent: false },
  { id: 2, name: "宿舍旁阿姨麵店", type: "麵", price: 80, location: "宿舍附近", preference: 78, recent: true },
  { id: 3, name: "山下健康餐盒", type: "健康餐", price: 125, location: "山下", preference: 92, recent: false },
];

const decisions = [
  { id: "food", label: "今天吃什麼", icon: Soup, prompt: "只從你的店家清單推薦" },
  { id: "assignment", label: "作業優先順序", icon: BookOpenCheck, prompt: "先處理最危險的一份" },
  { id: "attendance", label: "出席風險", icon: CalendarDays, prompt: "算缺席率與點名風險" },
  { id: "break", label: "空堂要做什麼", icon: Sprout, prompt: "把零碎時間排成小計畫" },
  { id: "budget", label: "月底還能花多少", icon: PiggyBank, prompt: "把安全日預算算出來" },
  { id: "outfit", label: "今天穿什麼", icon: Shirt, prompt: "依天氣與行程建議" },
  { id: "group", label: "小組報告救援", icon: UsersRound, prompt: "拆工作與排時程" },
];

const defaultForm = {
  name: "",
  type: "便當",
  price: 100,
  location: "校門口",
  preference: 80,
};

const starterAssignments = [
  { id: 1, title: "資料庫作業", dueDate: "2026-07-18", hours: 3, difficulty: 4, weight: 20, group: false, done: false },
  { id: 2, title: "英文報告", dueDate: "2026-07-20", hours: 2, difficulty: 3, weight: 15, group: true, done: false },
  { id: 3, title: "通識心得", dueDate: "2026-07-24", hours: 1, difficulty: 2, weight: 8, group: false, done: false },
];

const defaultAssignmentForm = {
  title: "",
  dueDate: "2026-07-18",
  hours: 2,
  difficulty: 3,
  weight: 10,
  group: false,
};

const defaultAttendanceForm = {
  courseName: "資料庫系統",
  totalClasses: 18,
  attendedClasses: 7,
  absences: 2,
  attendanceWeight: 10,
  absenceLimit: 33,
  rollCallToday: true,
  importance: 4,
};

const defaultOutfitForm = {
  sportsClass: false,
  ridingScooter: true,
  formalEvent: false,
  coldClassroom: true,
};

const defaultBreakForm = {
  duration: 60,
  state: "homework",
};

const defaultBudgetForm = {
  balance: 3800,
  daysLeft: 12,
  fixedCost: 1000,
  mealPlans: 400,
  transport: 400,
  emergency: 600,
};

const defaultGroupForm = {
  topic: "消費行為分析",
  members: 4,
  dueDate: "2026-07-24",
  presentationMinutes: 8,
  needsSlides: true,
  tasks: ["找資料與統計數據", "整理問題背景", "製作簡報", "結論與上台報告"],
};

const csvExample = `店名,類型,平均價格,地點,喜好分數
山上炒飯,小吃,90,校門口,82
山下健康餐,健康餐,130,山下,90`;

const headerAliases = {
  name: ["店名", "名稱", "餐廳", "餐廳名稱", "店家", "店家名稱", "name"],
  type: ["類型", "分類", "種類", "餐點類型", "type", "category"],
  price: ["平均價格", "價格", "預算", "價錢", "price"],
  location: ["地點", "位置", "區域", "地址", "location"],
  preference: ["喜好分數", "喜好", "評分", "分數", "preference", "score"],
};

function parseCsvLine(line) {
  const cells = [];
  let current = "";
  let quoted = false;
  for (const char of line) {
    if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

function normalizeHeader(value) {
  return value.replace(/^\uFEFF/, "").trim().toLowerCase();
}

function getHeaderIndex(headers, key, fallbackIndex) {
  const aliases = headerAliases[key].map(normalizeHeader);
  const foundIndex = headers.findIndex((header) => aliases.includes(normalizeHeader(header)));
  return foundIndex >= 0 ? foundIndex : fallbackIndex;
}

function hasKnownHeader(cells) {
  const normalizedCells = cells.map(normalizeHeader);
  return Object.values(headerAliases).some((aliases) =>
    aliases.some((alias) => normalizedCells.includes(normalizeHeader(alias)))
  );
}

function parseStoreCsv(text) {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) return [];
  const firstCells = parseCsvLine(lines[0]);
  const hasHeader = hasKnownHeader(firstCells);
  const rows = hasHeader ? lines.slice(1) : lines;
  const indexes = hasHeader
    ? {
        name: getHeaderIndex(firstCells, "name", 0),
        type: getHeaderIndex(firstCells, "type", 1),
        price: getHeaderIndex(firstCells, "price", 2),
        location: getHeaderIndex(firstCells, "location", 3),
        preference: getHeaderIndex(firstCells, "preference", 4),
      }
    : { name: 0, type: 1, price: 2, location: 3, preference: 4 };

  return rows
    .map((line, index) => {
      const cells = parseCsvLine(line);
      const name = cells[indexes.name]?.trim();
      const type = cells[indexes.type]?.trim() || "未分類";
      const price = cells[indexes.price]?.trim() || "100";
      const location = cells[indexes.location]?.trim() || "未填地點";
      const preference = cells[indexes.preference]?.trim() || "80";
      if (!name) return null;
      return {
        id: Date.now() + index,
        name,
        type,
        price: Number(price) || 100,
        location,
        preference: Number(preference) || 80,
        recent: false,
      };
    })
    .filter(Boolean);
}

const assignmentResult = {
  title: "先完成「資料庫作業」",
  subtitle: "準時繳交機率 82%",
  reason: "明天截止，且需要較長時間完成；現在開始可以避免明晚趕工。",
  tag: "今日最佳下一步",
  score: 82,
};

function readStoredStores() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw === null) return starterStores;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((store) => !deprecatedStarterStoreNames.has(store.name)) : starterStores;
  } catch {
    return starterStores;
  }
}

function readStoredAssignments() {
  try {
    const raw = localStorage.getItem(ASSIGNMENT_KEY);
    if (raw === null) return starterAssignments;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : starterAssignments;
  } catch {
    return starterAssignments;
  }
}

function daysUntilDue(dueDate) {
  const today = new Date("2026-07-17T00:00:00+08:00");
  const due = new Date(`${dueDate}T00:00:00+08:00`);
  return Math.ceil((due - today) / 86400000);
}

function describeDue(days) {
  if (days < 0) return `已逾期 ${Math.abs(days)} 天`;
  if (days === 0) return "今天截止";
  if (days === 1) return "明天截止";
  return `${days} 天後截止`;
}

function scoreAssignment(item) {
  if (item.done) return -1;
  const days = daysUntilDue(item.dueDate);
  const urgency = days < 0 ? 100 : Math.max(8, 100 - days * 13);
  const effort = Math.min(100, Number(item.hours) * 18);
  const difficulty = Number(item.difficulty) * 20;
  const weight = Math.min(100, Number(item.weight) * 4);
  const group = item.group ? 82 : 35;
  return Math.round(urgency * 0.36 + effort * 0.18 + difficulty * 0.18 + weight * 0.18 + group * 0.1);
}

function rankAssignments(assignments) {
  return assignments
    .map((item) => ({ ...item, daysLeft: daysUntilDue(item.dueDate), score: scoreAssignment(item) }))
    .sort((a, b) => Number(a.done) - Number(b.done) || b.score - a.score || a.daysLeft - b.daysLeft);
}

function buildAssignmentReason(item) {
  if (!item) return "先新增作業，校園小幫手會用截止日期、預估時間、難度和成績占比幫你排序。";
  const parts = [
    describeDue(item.daysLeft),
    `需要 ${item.hours} 小時`,
    `難度 ${item.difficulty}/5`,
    `占總成績 ${item.weight}%`,
  ];
  if (item.group) parts.push("需要組員配合");
  return parts.join("、");
}

function readStoredAttendance() {
  try {
    const raw = localStorage.getItem(ATTENDANCE_KEY);
    if (raw === null) return { courses: [], selectedId: null, form: defaultAttendanceForm };
    const parsed = JSON.parse(raw);
    if (parsed?.courses && Array.isArray(parsed.courses)) {
      const selectedCourse = parsed.courses.find((course) => course.id === parsed.selectedId) ?? parsed.courses[0];
      return {
        courses: parsed.courses,
        selectedId: selectedCourse?.id ?? null,
        form: selectedCourse ? { ...defaultAttendanceForm, ...selectedCourse } : defaultAttendanceForm,
      };
    }
    if (parsed && typeof parsed === "object") {
      const migrated = { ...defaultAttendanceForm, ...parsed, id: Date.now() };
      return { courses: [migrated], selectedId: migrated.id, form: migrated };
    }
    return { courses: [], selectedId: null, form: defaultAttendanceForm };
  } catch {
    return { courses: [], selectedId: null, form: defaultAttendanceForm };
  }
}

function readStoredBudget() {
  try {
    const raw = localStorage.getItem(BUDGET_KEY);
    if (raw === null) return defaultBudgetForm;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? { ...defaultBudgetForm, ...parsed } : defaultBudgetForm;
  } catch {
    return defaultBudgetForm;
  }
}

function readStoredGroup() {
  try {
    const raw = localStorage.getItem(GROUP_KEY);
    if (raw === null) return defaultGroupForm;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return defaultGroupForm;

    const members = Math.max(1, Math.min(8, Number(parsed.members) || defaultGroupForm.members));
    const savedTasks = Array.isArray(parsed.tasks) ? parsed.tasks : [];
    const tasks = savedTasks.slice(0, members);
    while (tasks.length < members) {
      tasks.push(defaultGroupForm.tasks[tasks.length % defaultGroupForm.tasks.length]);
    }

    return { ...defaultGroupForm, ...parsed, members, tasks };
  } catch {
    return defaultGroupForm;
  }
}

function calculateAttendanceRisk(form) {
  const totalClasses = Math.max(1, Number(form.totalClasses) || 1);
  const attendedClasses = Math.max(0, Number(form.attendedClasses) || 0);
  const absences = Math.max(0, Number(form.absences) || 0);
  const completedClasses = Math.max(1, attendedClasses + absences);
  const currentAbsenceRate = Math.min(100, (absences / completedClasses) * 100);
  const afterAbsenceRate = Math.min(100, ((absences + 1) / (completedClasses + 1)) * 100);
  const projectedAbsenceRate = Math.min(100, ((absences + 1) / totalClasses) * 100);
  const limit = Math.max(1, Number(form.absenceLimit) || 33);
  const importance = Number(form.importance) || 1;
  const rollCallPenalty = form.rollCallToday ? 18 : 0;
  const limitPressure = Math.max(0, afterAbsenceRate - limit + 8) * 2.2;
  const gradePressure = Math.min(20, Number(form.attendanceWeight) || 0);
  const riskScore = Math.round(Math.min(100, limitPressure + importance * 9 + rollCallPenalty + gradePressure));
  const level = riskScore >= 72 || afterAbsenceRate >= limit ? "高" : riskScore >= 42 ? "中" : "低";
  const recommendation = level === "高"
    ? "建議今天出席，這堂課缺席後會接近或超過老師規定。"
    : level === "中"
      ? "可以請假但要小心，建議確認今天是否點名和課程內容。"
      : "風險偏低，但仍建議保留缺席額度給真正需要的時候。";
  return {
    currentAbsenceRate,
    afterAbsenceRate,
    projectedAbsenceRate,
    riskScore,
    level,
    recommendation,
  };
}

function scoreStore(store, filters) {
  const priceUnlimited = filters.budget === "不限";
  const priceScore = priceUnlimited ? 100 : store.price <= filters.budget ? 100 - Math.max(0, filters.budget - store.price) * 0.08 : 35;
  const typeScore = filters.type === "不限" || store.type === filters.type ? 100 : 45;
  const locationScore = filters.location === "不限" || store.location === filters.location ? 100 : 45;
  const recentScore = filters.excludeRecent && store.recent ? 12 : 100;
  const groupScore = filters.people > 1 ? Math.min(6, Math.max(0, 100 - store.price) * 0.02) : 0;
  return Math.round(priceScore * 0.3 + typeScore * 0.18 + locationScore * 0.16 + store.preference * 0.24 + recentScore * 0.1 + groupScore);
}

function rankStores(stores, filters) {
  return stores.map((store) => ({ ...store, score: scoreStore(store, filters) })).sort((a, b) => b.score - a.score);
}

function getStoreTypes(stores) {
  return [...new Set(stores.map((store) => store.type).filter(Boolean))];
}

function getStoreLocations(stores) {
  return [...new Set(stores.map((store) => store.location).filter(Boolean))];
}

function getMatchingStores(rankedStores, filters) {
  return rankedStores.filter((store) =>
    (filters.budget === "不限" || store.price <= filters.budget) &&
    (filters.type === "不限" || store.type === filters.type) &&
    (filters.location === "不限" || store.location === filters.location) &&
    !(filters.excludeRecent && store.recent)
  );
}

function pickWeightedStore(stores, avoidId) {
  const candidates = stores.length > 1 ? stores.filter((store) => store.id !== avoidId) : stores;
  const totalWeight = candidates.reduce((sum, store) => sum + Math.max(1, store.score ?? 1), 0);
  let cursor = Math.random() * totalWeight;
  for (const store of candidates) {
    cursor -= Math.max(1, store.score ?? 1);
    if (cursor <= 0) return store;
  }
  return candidates[0];
}

function buildFoodResult(stores, filters, avoidId = null) {
  if (stores.length === 0) {
    return {
      title: "先新增幾間常吃的店",
      subtitle: "店家清單是空的",
      reason: "校園小幫手只會從你建立的店家清單推薦，這樣才不會推到學校附近根本沒有的店。",
      tag: "需要店家",
      score: "--",
      store: null,
    };
  }

  const ranked = rankStores(stores, filters);
  const strictMatches = getMatchingStores(ranked, filters);
  const onlyOneExactMatch = strictMatches.length === 1 && ranked.length > 1;
  const pool = strictMatches.length > 1 ? strictMatches : ranked;
  const best = pickWeightedStore(pool, avoidId);
  const prefix = strictMatches.length === 0
    ? "沒有完全符合條件，所以先給你最接近的一家。"
    : onlyOneExactMatch && best.id !== strictMatches[0].id
      ? "這個類型目前只有一間，先幫你換一家接近的。"
      : filters.budget === "不限" ? "符合你的類型條件，這次不限制預算。" : "符合你的預算與類型條件。";

  return {
    title: `午餐吃「${best.name}」`,
    subtitle: `推薦分數 ${best.score}/100`,
    reason: `${prefix} 平均 ${best.price} 元，地點在${best.location}。`,
    tag: strictMatches.length === 0 || (onlyOneExactMatch && best.id !== strictMatches[0].id) ? "換一家" : best.type,
    score: best.score,
    store: best,
  };
}

const PCCU_WEATHER_URL = "https://api.idev.tw/pccu_weather.php";

function getGreeting(date) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 11) return "\u65e9\u5b89";
  if (hour >= 11 && hour < 18) return "\u5348\u5b89";
  return "\u665a\u5b89";
}

function formatTaiwanDate(date) {
  const weekdays = ["\u65e5", "\u4e00", "\u4e8c", "\u4e09", "\u56db", "\u4e94", "\u516d"];
  return `${date.getFullYear()} \u5e74 ${date.getMonth() + 1} \u6708 ${date.getDate()} \u65e5\uff08${weekdays[date.getDay()]}\uff09`;
}

function parsePccuWeather(data) {
  const campus = Array.isArray(data) ? data[0] : data;
  if (!campus) return { temperature: null, rain: null, humidity: null, condition: "", updatedAt: null };
  return {
    temperature: Number.isFinite(Number(campus.Tempature)) ? Number(campus.Tempature) : null,
    rain: Number.isFinite(Number(campus.RainFall)) ? Number(campus.RainFall) : null,
    humidity: Number.isFinite(Number(campus.Humidity)) ? Number(campus.Humidity) : null,
    condition: String(campus.WeatherDesciption ?? ""),
    updatedAt: campus.UpdateTime ?? null,
  };
}

function buildOutfitPlan(weather, options) {
  const temp = Number(weather.temperature);
  const rain = Number(weather.rain) || 0;
  const humidity = Number(weather.humidity) || 0;
  const isReady = weather.status === "ready" && Number.isFinite(temp);
  const isHot = isReady && temp >= 28;
  const isCool = isReady && temp < 22;
  const isHumid = humidity >= 75;
  const mayRain = rain > 0 || String(weather.condition ?? "").includes("雨");
  const base = [];
  const carry = [];
  const notes = [];

  if (options.formalEvent) {
    base.push(isHot ? "薄襯衫或素色上衣" : "襯衫加薄外套");
    base.push("深色長褲");
    notes.push("有正式場合，先避開拖鞋、短褲和太皺的上衣。");
  } else if (options.sportsClass) {
    base.push("排汗短袖");
    base.push("運動褲或好活動的長褲");
    carry.push("替換上衣");
    notes.push("有體育課，材質比造型重要，流汗後換一件會舒服很多。");
  } else if (isHot || isHumid) {
    base.push("短袖上衣");
    base.push("透氣長褲或寬褲");
  } else if (isCool) {
    base.push("薄長袖");
    base.push("長褲");
    carry.push("可收納外套");
  } else {
    base.push("短袖或薄長袖");
    base.push("長褲");
  }

  if (mayRain) {
    carry.push(options.ridingScooter ? "輕便雨衣" : "折疊傘");
    notes.push(options.ridingScooter ? "今天騎車建議帶雨衣，山上天氣變很快。" : "可能下雨，傘放包包比較穩。");
  } else if (options.ridingScooter) {
    carry.push("薄外套");
    notes.push("騎車上山風會比較涼，薄外套比厚外套實用。");
  }

  if (options.coldClassroom && !carry.includes("薄外套")) {
    carry.push("薄外套");
    notes.push("教室冷氣可能偏強，薄外套可以救命。");
  }

  if (isHumid) notes.push("濕度偏高，避開厚棉或不透氣材質。");
  if (!isReady) notes.push("天氣資料暫時讀不到，先用山上常見溫差做保守建議。");

  return {
    summary: isReady
      ? `文化大學 ${temp.toFixed(1)} C，${weather.condition || "天氣資料更新中"}，濕度 ${humidity}% ，雨量 ${rain} mm。`
      : "文大即時氣象暫時讀不到，先用保守穿搭建議。",
    base,
    carry: [...new Set(carry)],
    notes,
  };
}

function buildBreakPlan(form) {
  const duration = Number(form.duration) || 60;
  const state = form.state;
  const minutes = duration === 120 ? 125 : duration;
  const stateLabels = {
    tired: "很累",
    homework: "有作業",
    exercise: "想運動",
    chill: "想耍廢",
    growth: "想提升自己",
  };
  const templates = {
    tired: [
      [10, "買飲料或補水"],
      [Math.max(10, minutes - 25), "閉眼休息或安靜滑手機"],
      [10, "整理下一堂課資料"],
      [5, "走去教室"],
    ],
    homework: [
      [10, "買飲料、打開資料"],
      [Math.max(15, minutes - 25), "處理最急的作業"],
      [10, "整理檔案並記下下一步"],
      [5, "走去教室"],
    ],
    exercise: [
      [10, "換鞋或熱身"],
      [Math.max(15, minutes - 25), "快走、操場或簡單伸展"],
      [10, "擦汗補水"],
      [5, "走去教室"],
    ],
    chill: [
      [10, "買點喝的"],
      [Math.max(15, minutes - 25), "放空、聽音樂或短影片"],
      [10, "收心整理下一堂"],
      [5, "走去教室"],
    ],
    growth: [
      [10, "找安靜位置"],
      [Math.max(15, minutes - 25), "看一段課外內容或整理筆記"],
      [10, "寫下三個重點"],
      [5, "走去教室"],
    ],
  };
  const schedule = templates[state] ?? templates.homework;
  return {
    title: `你有 ${minutes} 分鐘空堂`,
    subtitle: `目前狀態：${stateLabels[state] ?? "有作業"}`,
    schedule,
    score: state === "tired" || state === "chill" ? 76 : 86,
  };
}

function calculateBudgetPlan(form) {
  const balance = Math.max(0, Number(form.balance) || 0);
  const daysLeft = Math.max(1, Number(form.daysLeft) || 1);
  const fixedCost = Math.max(0, Number(form.fixedCost) || 0);
  const mealPlans = Math.max(0, Number(form.mealPlans) || 0);
  const transport = Math.max(0, Number(form.transport) || 0);
  const emergency = Math.max(0, Number(form.emergency) || 0);
  const required = fixedCost + mealPlans + transport;
  const usable = balance - required - emergency;
  const daily = Math.floor(Math.max(0, usable) / daysLeft);
  const mealCap = Math.max(0, Math.min(daily - 50, Math.floor(daily * 0.75)));
  const level = usable < 0 ? "危險" : daily < 120 ? "偏緊" : daily < 220 ? "安全" : "寬鬆";
  const suggestion = usable < 0
    ? "必要支出已經超過可用餘額，這週先取消非必要聚餐。"
    : daily < 120
      ? "每天能花的不多，餐費先壓低，飲料和宵夜要挑一天吃就好。"
      : daily < 220
        ? "可以正常吃飯，但要留意聚餐和臨時交通費。"
        : "目前還算寬鬆，可以保留彈性，但不要把預備金花掉。";
  return { balance, daysLeft, required, emergency, usable, daily, mealCap, level, suggestion };
}

function buildGroupPlan(form) {
  const members = Math.max(1, Math.min(8, Number(form.members) || 1));
  const minutes = Math.max(3, Number(form.presentationMinutes) || 8);
  const names = Array.from({ length: members }, (_, index) => `組員 ${String.fromCharCode(65 + index)}`);
  const taskPool = [
    "找資料與統計數據",
    "整理問題背景",
    "分析案例與重點",
    form.needsSlides ? "製作簡報" : "整理書面資料",
    "結論與上台報告",
    "檢查引用與格式",
    "統整講稿",
    "彩排與計時",
  ];
  const customTasks = Array.isArray(form.tasks) ? form.tasks : [];
  const tasks = names.map((name, index) => ({
    name,
    task: customTasks[index]?.trim() || taskPool[index % taskPool.length],
  }));
  const today = new Date();
  const due = new Date(`${form.dueDate}T00:00:00+08:00`);
  const daysLeft = Number.isNaN(due.getTime()) ? 7 : Math.max(0, Math.ceil((due - today) / 86400000));
  const timeline = daysLeft <= 2
    ? [
        ["今天", "先定架構、分配每個人的範圍"],
        ["明天", form.needsSlides ? "完成簡報初版與講稿" : "完成報告初稿"],
        ["截止前", `彩排 ${minutes} 分鐘，刪掉超時內容`],
      ]
    : [
        ["今天", "確認架構與分工"],
        ["兩天內", "資料蒐集完成"],
        ["截止前三天", form.needsSlides ? "完成初版簡報" : "完成報告初稿"],
        ["截止前一天", `彩排 ${minutes} 分鐘並修稿`],
      ];
  return {
    title: `${form.topic || "小組報告"} 救援計畫`,
    subtitle: `${members} 人 · ${minutes} 分鐘報告 · ${daysLeft} 天後截止`,
    tasks,
    timeline,
    daysLeft,
    urgency: daysLeft <= 2 ? "很急" : daysLeft <= 5 ? "偏急" : "可控",
  };
}

function DecisionRow({ item, active, onClick }) {
  const Icon = item.icon;
  return (
    <button className={`decision-row ${active ? "active" : ""}`} onClick={onClick}>
      <span className="decision-icon"><Icon size={20} /></span>
      <span>
        <strong>{item.label}</strong>
        <small>{item.prompt}</small>
      </span>
      <ChevronRight size={18} />
    </button>
  );
}

export function App() {
  const initialAttendance = readStoredAttendance();
  const [view, setView] = useState("home");
  const [stores, setStores] = useState(readStoredStores);
  const [lastEaten, setLastEaten] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(LAST_EATEN_KEY)) ?? null;
    } catch {
      return null;
    }
  });
  const [form, setForm] = useState(defaultForm);
  const [csvText, setCsvText] = useState("");
  const [csvMessage, setCsvMessage] = useState("");
  const [filters, setFilters] = useState({ budget: "不限", type: "不限", location: "不限", excludeRecent: true, people: 1 });
  const [assignments, setAssignments] = useState(readStoredAssignments);
  const [assignmentForm, setAssignmentForm] = useState(defaultAssignmentForm);
  const [attendanceForm, setAttendanceForm] = useState(initialAttendance.form);
  const [attendanceCourses, setAttendanceCourses] = useState(initialAttendance.courses);
  const [selectedAttendanceId, setSelectedAttendanceId] = useState(initialAttendance.selectedId);
  const [attendanceSaved, setAttendanceSaved] = useState(true);
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeDecision, setActiveDecision] = useState("assignment");
  const [result, setResult] = useState(assignmentResult);
  const [lastRecommendationId, setLastRecommendationId] = useState(null);
  const [outfitForm, setOutfitForm] = useState(defaultOutfitForm);
  const [breakForm, setBreakForm] = useState(defaultBreakForm);
  const [budgetForm, setBudgetForm] = useState(readStoredBudget);
  const [groupForm, setGroupForm] = useState(readStoredGroup);
  const [now, setNow] = useState(() => new Date());
  const [campusWeather, setCampusWeather] = useState({
    status: "loading",
    temperature: null,
    rain: null,
    humidity: null,
  });

  useEffect(() => {
    localStorage.setItem(STORE_KEY, JSON.stringify(stores));
  }, [stores]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadCampusWeather() {
      try {
        const response = await fetch(PCCU_WEATHER_URL, { cache: "no-store" });
        if (!response.ok) throw new Error("weather unavailable");
        const data = await response.json();
        const parsed = parsePccuWeather(data);
        if (cancelled) return;
        setCampusWeather({
          status: parsed.temperature === null ? "unavailable" : "ready",
          ...parsed,
        });
      } catch {
        if (!cancelled) {
          setCampusWeather({ status: "unavailable", temperature: null, rain: null, humidity: null });
        }
      }
    }

    loadCampusWeather();
    const timer = window.setInterval(loadCampusWeather, 10 * 60000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (lastEaten) localStorage.setItem(LAST_EATEN_KEY, JSON.stringify(lastEaten));
  }, [lastEaten]);

  useEffect(() => {
    localStorage.setItem(ASSIGNMENT_KEY, JSON.stringify(assignments));
  }, [assignments]);

  useEffect(() => {
    localStorage.setItem(BUDGET_KEY, JSON.stringify(budgetForm));
  }, [budgetForm]);

  useEffect(() => {
    localStorage.setItem(GROUP_KEY, JSON.stringify(groupForm));
  }, [groupForm]);

  const persistAttendanceCourses = (courses, selectedId) => {
    localStorage.setItem(ATTENDANCE_KEY, JSON.stringify({ courses, selectedId }));
  };

  const storeTypes = useMemo(() => getStoreTypes(stores), [stores]);
  const storeLocations = useMemo(() => getStoreLocations(stores), [stores]);
  const typeOptions = useMemo(() => ["不限", ...storeTypes], [storeTypes]);
  const locationOptions = useMemo(() => ["不限", ...storeLocations], [storeLocations]);
  const rankedStores = useMemo(() => rankStores(stores, filters), [stores, filters]);
  const topThree = useMemo(() => {
    const matches = getMatchingStores(rankedStores, filters);
    return (matches.length ? matches : rankedStores).slice(0, 3);
  }, [rankedStores, filters]);
  const rankedAssignments = useMemo(() => rankAssignments(assignments), [assignments]);
  const topAssignment = rankedAssignments.find((item) => !item.done) ?? rankedAssignments[0];
  const attendanceRisk = useMemo(() => calculateAttendanceRisk(attendanceForm), [attendanceForm]);
  const outfitPlan = useMemo(() => buildOutfitPlan(campusWeather, outfitForm), [campusWeather, outfitForm]);
  const breakPlan = useMemo(() => buildBreakPlan(breakForm), [breakForm]);
  const budgetPlan = useMemo(() => calculateBudgetPlan(budgetForm), [budgetForm]);
  const groupPlan = useMemo(() => buildGroupPlan(groupForm), [groupForm]);

  useEffect(() => {
    if (!typeOptions.includes(filters.type)) {
      setFilters((current) => ({ ...current, type: "不限" }));
    }
  }, [filters.type, typeOptions]);

  useEffect(() => {
    if (!locationOptions.includes(filters.location)) {
      setFilters((current) => ({ ...current, location: "不限" }));
    }
  }, [filters.location, locationOptions]);

  const runFood = () => {
    const nextResult = buildFoodResult(stores, filters, lastRecommendationId);
    setResult(nextResult);
    setLastRecommendationId(nextResult.store?.id ?? null);
    setActiveDecision("food");
    setView("food");
    setPanelOpen(false);
  };

  const runDecision = (type = activeDecision) => {
    if (type === "food") return runFood();
    if (type === "assignment") {
      setResult({
        title: topAssignment ? `先完成「${topAssignment.title}」` : "先新增一份作業",
        subtitle: topAssignment ? `優先分數 ${topAssignment.score}/100` : "還沒有作業資料",
        reason: buildAssignmentReason(topAssignment),
        tag: "作業優先",
        score: topAssignment?.score ?? "--",
      });
      setActiveDecision("assignment");
      setPanelOpen(false);
      setView("assignment");
      return;
    }
    if (type === "attendance") {
      setResult({
        title: `${attendanceForm.courseName}：出席風險 ${attendanceRisk.level}`,
        subtitle: `今天缺席後 ${attendanceRisk.afterAbsenceRate.toFixed(1)}%`,
        reason: attendanceRisk.recommendation,
        tag: "出席風險",
        score: attendanceRisk.riskScore,
      });
      setActiveDecision("attendance");
      setPanelOpen(false);
      setView("attendance");
      return;
    }
    if (type === "group") {
      setResult({
        title: groupPlan.title,
        subtitle: groupPlan.subtitle,
        reason: groupPlan.timeline.map(([day, task]) => `${day}：${task}`).join(" / "),
        tag: `小組報告：${groupPlan.urgency}`,
        score: groupPlan.urgency === "很急" ? 70 : 86,
      });
      setActiveDecision("group");
      setPanelOpen(false);
      setView("group");
      return;
    }
    if (type === "budget") {
      setResult({
        title: `每日安全預算 ${budgetPlan.daily} 元`,
        subtitle: `剩 ${budgetPlan.daysLeft} 天，必要支出 ${budgetPlan.required} 元`,
        reason: budgetPlan.suggestion,
        tag: `月底預算：${budgetPlan.level}`,
        score: budgetPlan.level === "危險" ? 45 : budgetPlan.level === "偏緊" ? 64 : 86,
      });
      setActiveDecision("budget");
      setPanelOpen(false);
      setView("budget");
      return;
    }
    if (type === "break") {
      setResult({
        title: breakPlan.title,
        subtitle: breakPlan.subtitle,
        reason: breakPlan.schedule.map(([minutes, task]) => `${minutes} 分鐘：${task}`).join(" / "),
        tag: "空堂安排",
        score: breakPlan.score,
      });
      setActiveDecision("break");
      setPanelOpen(false);
      setView("break");
      return;
    }
    if (type === "outfit") {
      setResult({
        title: "今天穿搭已整理好",
        subtitle: outfitPlan.summary,
        reason: [...outfitPlan.base, ...outfitPlan.carry].join(" + "),
        tag: "穿搭建議",
        score: campusWeather.status === "ready" ? 88 : 72,
      });
      setActiveDecision("outfit");
      setPanelOpen(false);
      setView("outfit");
      return;
    }
    setResult(assignmentResult);
    setActiveDecision(type);
    setPanelOpen(false);
    setView("home");
  };

  const addStore = (event) => {
    event.preventDefault();
    if (!form.name.trim()) return;
    const nextStore = {
      ...form,
      id: Date.now(),
      price: Number(form.price) || 100,
      preference: Number(form.preference) || 80,
      recent: false,
      name: form.name.trim(),
      type: form.type.trim() || "未分類",
      location: form.location.trim() || "未填地點",
    };
    setStores((current) => [
      nextStore,
      ...current,
    ]);
    setForm((current) => ({ ...defaultForm, type: nextStore.type, location: nextStore.location }));
  };

  const removeStore = (id) => {
    setStores((current) => {
      const nextStores = current.filter((store) => store.id !== id);
      setResult((currentResult) => currentResult.store?.id === id || nextStores.length === 0 ? buildFoodResult(nextStores, filters) : currentResult);
      if (lastEaten?.id === id || nextStores.length === 0) {
        setLastEaten(null);
        localStorage.removeItem(LAST_EATEN_KEY);
      }
      return nextStores;
    });
  };

  const importCsv = () => {
    const imported = parseStoreCsv(csvText);
    if (imported.length === 0) {
      setCsvMessage("沒有讀到可匯入的店家，請確認至少有店名。");
      return;
    }
    setStores(imported);
    if (lastEaten && !imported.some((store) => store.id === lastEaten.id)) {
      setLastEaten(null);
      localStorage.removeItem(LAST_EATEN_KEY);
    }
    setCsvText("");
    setResult((currentResult) => currentResult.store ? buildFoodResult(imported, filters, currentResult.store.id) : currentResult);
    setCsvMessage(`已用 CSV 更新 ${imported.length} 間店家，舊清單已替換。`);
  };

  const handleCsvFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? "");
      const imported = parseStoreCsv(text);
      if (imported.length === 0) {
        setCsvMessage("CSV 檔沒有讀到可匯入的店家，請確認至少有店名。");
        return;
      }
      setStores(imported);
      if (lastEaten && !imported.some((store) => store.id === lastEaten.id)) {
        setLastEaten(null);
        localStorage.removeItem(LAST_EATEN_KEY);
      }
      setCsvText("");
      setResult((currentResult) => currentResult.store ? buildFoodResult(imported, filters, currentResult.store.id) : currentResult);
      setCsvMessage(`已用「${file.name}」更新 ${imported.length} 間店家，舊清單已替換。`);
      event.target.value = "";
    };
    reader.onerror = () => {
      setCsvMessage("讀取 CSV 檔失敗，請換一個檔案試試。");
    };
    reader.readAsText(file, "utf-8");
  };

  const resetStores = () => {
    setStores(starterStores);
    setLastEaten(null);
    localStorage.removeItem(LAST_EATEN_KEY);
  };

  const markAte = (store) => {
    if (!store) return;
    setStores((current) => current.map((item) => ({ ...item, recent: item.id === store.id })));
    setLastEaten({ id: store.id, name: store.name, date: "2026-07-17" });
    setResult((current) => ({ ...current, tag: "已記錄", reason: `已記錄今天吃了 ${store.name}。明天開啟「排除昨天吃過」時，校園小幫手會避開它。` }));
  };

  const addAssignment = (event) => {
    event.preventDefault();
    if (!assignmentForm.title.trim()) return;
    const nextAssignment = {
      ...assignmentForm,
      id: Date.now(),
      title: assignmentForm.title.trim(),
      hours: Number(assignmentForm.hours) || 1,
      difficulty: Number(assignmentForm.difficulty) || 1,
      weight: Number(assignmentForm.weight) || 0,
      done: false,
    };
    setAssignments((current) => {
      const nextAssignments = [nextAssignment, ...current];
      localStorage.setItem(ASSIGNMENT_KEY, JSON.stringify(nextAssignments));
      return nextAssignments;
    });
    setAssignmentForm((current) => ({ ...defaultAssignmentForm, dueDate: current.dueDate }));
  };

  const toggleAssignmentDone = (id) => {
    setAssignments((current) => {
      const nextAssignments = current.map((item) => item.id === id ? { ...item, done: !item.done } : item);
      localStorage.setItem(ASSIGNMENT_KEY, JSON.stringify(nextAssignments));
      return nextAssignments;
    });
  };

  const removeAssignment = (id) => {
    setAssignments((current) => {
      const nextAssignments = current.filter((item) => item.id !== id);
      localStorage.setItem(ASSIGNMENT_KEY, JSON.stringify(nextAssignments));
      return nextAssignments;
    });
  };

  const campusLabel = String.fromCharCode(25991, 21270, 22823, 23416);
  const loadingLabel = String.fromCharCode(25991, 22823, 21363, 26178, 27683, 35937, 35712, 21462, 20013);
  const unavailableLabel = String.fromCharCode(25991, 22823, 21363, 26178, 27683, 35937, 26283, 28961, 36039, 26009);
  const humidityLabel = String.fromCharCode(28629, 24230);
  const rainLabel = String.fromCharCode(38632, 37327);
  const noFakeWeatherLabel = String.fromCharCode(19981, 39023, 31034, 20551, 22825, 27683, 65292, 31245, 24460, 33258, 21205, 26356, 26032);
  const weatherTitle = campusWeather.status === "ready"
    ? `${campusLabel} ${Number(campusWeather.temperature).toFixed(1)} C ${campusWeather.condition ?? ""}`
    : campusWeather.status === "loading"
      ? loadingLabel
      : unavailableLabel;
  const weatherDetail = campusWeather.status === "ready"
    ? `${humidityLabel} ${campusWeather.humidity}% / ${rainLabel} ${campusWeather.rain} mm`
    : noFakeWeatherLabel;

  return (
    <main className="mobile-prototype">
      <section className="app-shell">
        <header className="topbar">
          <div>
            <h1>校園小幫手</h1>
            <p>大學生的生活決策助手</p>
          </div>
        </header>

        <section className="greeting">
          <div>
            <h2>{`${getGreeting(now)}\uff0c${USER_NICKNAME}`}</h2>
            <p>{formatTaiwanDate(now)}</p>
          </div>
          <div className="weather">
            <strong>{weatherTitle}</strong>
            <span>{weatherDetail}</span>
          </div>
        </section>

        {view === "food" ? (
          <FoodView
            filters={filters}
            setFilters={setFilters}
            stores={stores}
            typeOptions={typeOptions}
            locationOptions={locationOptions}
            storeTypes={storeTypes}
            storeLocations={storeLocations}
            form={form}
            setForm={setForm}
            addStore={addStore}
            removeStore={removeStore}
            resetStores={resetStores}
            csvText={csvText}
            setCsvText={setCsvText}
            csvMessage={csvMessage}
            importCsv={importCsv}
            handleCsvFile={handleCsvFile}
            runFood={runFood}
            markAte={markAte}
            topThree={topThree}
            result={result}
            lastEaten={lastEaten}
          />
        ) : view === "assignment" ? (
          <AssignmentView
            assignments={assignments}
            rankedAssignments={rankedAssignments}
            form={assignmentForm}
            setForm={setAssignmentForm}
            addAssignment={addAssignment}
            toggleDone={toggleAssignmentDone}
            removeAssignment={removeAssignment}
            runAssignment={() => runDecision("assignment")}
          />
        ) : view === "attendance" ? (
          <AttendanceView
            form={attendanceForm}
            setForm={setAttendanceForm}
            courses={attendanceCourses}
            setCourses={setAttendanceCourses}
            selectedId={selectedAttendanceId}
            setSelectedId={setSelectedAttendanceId}
            persistCourses={persistAttendanceCourses}
            risk={attendanceRisk}
            saved={attendanceSaved}
            setSaved={setAttendanceSaved}
            runAttendance={() => runDecision("attendance")}
          />
        ) : view === "outfit" ? (
          <OutfitView
            weather={campusWeather}
            form={outfitForm}
            setForm={setOutfitForm}
            plan={outfitPlan}
            refresh={() => runDecision("outfit")}
          />
        ) : view === "break" ? (
          <BreakView
            form={breakForm}
            setForm={setBreakForm}
            plan={breakPlan}
            refresh={() => runDecision("break")}
          />
        ) : view === "budget" ? (
          <BudgetView
            form={budgetForm}
            setForm={setBudgetForm}
            plan={budgetPlan}
            refresh={() => runDecision("budget")}
          />
        ) : view === "group" ? (
          <GroupView
            form={groupForm}
            setForm={setGroupForm}
            plan={groupPlan}
            refresh={() => runDecision("group")}
          />
        ) : (
          <HomeView result={result} runDecision={runDecision} openPanel={() => setPanelOpen(true)} stores={stores} topThree={topThree} topAssignment={topAssignment} budgetPlan={budgetPlan} groupForm={groupForm} groupPlan={groupPlan} />
        )}

        <nav className="bottom-nav" aria-label="主要導覽">
          {[
            [Sprout, "首頁", view === "home", () => setView("home")],
            [Soup, "吃什麼", view === "food", () => runFood()],
            [WandSparkles, "決策", false, () => setPanelOpen(true)],
            [BookOpenCheck, "作業", view === "assignment", () => runDecision("assignment")],
            [PiggyBank, "預算", view === "budget", () => runDecision("budget")],
          ].map(([Icon, label, active, onClick]) => (
            <button className={active ? "active" : ""} key={label} onClick={onClick}>
              <span className="nav-icon"><Icon size={20} /></span>
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {panelOpen && (
          <section className="sheet" aria-label="探索更多決策">
            <button className="scrim" onClick={() => setPanelOpen(false)} aria-label="關閉" />
            <div className="sheet-panel">
              <div className="handle" />
              <h3>你現在想解決什麼？</h3>
              <p>選一個情境，校園小幫手會用你的條件算出建議。</p>
              {decisions.map((item) => (
                <DecisionRow item={item} key={item.id} active={activeDecision === item.id} onClick={() => runDecision(item.id)} />
              ))}
            </div>
          </section>
        )}
      </section>
    </main>
  );
}

function HomeView({ result, runDecision, openPanel, stores, topThree, topAssignment, budgetPlan, groupForm, groupPlan }) {
  const groupTopic = groupForm.topic?.trim();
  const hasCustomGroupReport = groupTopic && groupTopic !== defaultGroupForm.topic;
  const reminders = [
    topAssignment && {
      label: `${describeDue(topAssignment.daysLeft)}：${topAssignment.title}`,
      meta: `${topAssignment.score} 分`,
    },
    hasCustomGroupReport && {
      label: `${describeDue(groupPlan.daysLeft)}：${groupTopic}`,
      meta: groupPlan.urgency,
    },
  ].filter(Boolean);

  return (
    <>
      <section className="hero-card">
        <div className="hero-content">
          <span className="pill">{result.tag}</span>
          <h3>{result.title}</h3>
          <p>{result.reason}</p>
          <span className="focus-chip"><Sparkles size={14} /> 專注 90 分鐘，今日壓力 -28%</span>
        </div>
        <div className="score-ring">
          <span>{result.score ?? 82}%</span>
          <small>良好</small>
        </div>
      </section>
      <button className="primary-action" onClick={openPanel}><WandSparkles size={21} />今天先解決什麼？</button>
      <section className="quick-actions" aria-label="常用功能">
        <button onClick={() => runDecision("food")}><Soup size={18} /><span>吃什麼</span></button>
        <button onClick={() => runDecision("budget")}><PiggyBank size={18} /><span>預算</span></button>
        <button onClick={() => runDecision("assignment")}><BookOpenCheck size={18} /><span>作業</span></button>
      </section>
      <section className="grid">
        <article className="food-card">
          <div className="section-head"><h3>午餐推薦</h3><button onClick={() => runDecision("food")}>重算 <ChevronRight size={14} /></button></div>
          <h4>{topThree[0]?.name ?? "先新增店家"}</h4>
          <p>{stores.length} 間店可推薦</p>
          <div className="tags"><span>只推清單內</span><span>自動保存</span></div>
          <small>你們學校在山上也沒問題，推薦只會從你新增過的店家裡挑。</small>
        </article>
        <article className="budget-card">
          <div className="section-head"><h3>月底預算</h3><button onClick={() => runDecision("budget")}>更多 <ChevronRight size={14} /></button></div>
          <p>每日安全預算</p>
          <strong>${budgetPlan.daily}</strong>
          <div className="mini-ring">{budgetPlan.level}</div>
          {[
            [`可用金額 $${budgetPlan.usable}`, Math.min(100, Math.max(8, budgetPlan.usable / Math.max(1, budgetPlan.balance) * 100))],
            [`必要支出 $${budgetPlan.required}`, Math.min(100, Math.max(8, budgetPlan.required / Math.max(1, budgetPlan.balance) * 100))],
            [`預備金 $${budgetPlan.emergency}`, Math.min(100, Math.max(8, budgetPlan.emergency / Math.max(1, budgetPlan.balance) * 100))],
          ].map(([row, width]) => (
            <div className="expense" key={row}><span>{row}</span><i style={{ width: `${width}%` }} /></div>
          ))}
        </article>
      </section>
      <section className="reminders">
        <h3>提醒事項</h3>
        {reminders.length ? reminders.map((item) => (
          <p key={item.label}>{item.label} <strong>{item.meta}</strong></p>
        )) : (
          <p>目前沒有提醒事項 <strong>空</strong></p>
        )}
      </section>
    </>
  );
}

function OutfitView({ weather, form, setForm, plan, refresh }) {
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const tempText = weather.status === "ready" ? `${Number(weather.temperature).toFixed(1)} C` : "--";
  const conditionText = weather.status === "ready" ? weather.condition || "更新中" : "暫無資料";
  const items = [
    ["sportsClass", "今天有體育課", "優先排汗、好活動"],
    ["ridingScooter", "今天要騎機車", "考慮風、雨衣與安全"],
    ["formalEvent", "有正式場合", "上台、面試或報告"],
    ["coldClassroom", "教室冷氣很強", "帶薄外套比較穩"],
  ];

  return (
    <section className="outfit-workspace">
      <div className="page-title">
        <span className="page-icon"><Shirt size={22} /></span>
        <div>
          <h2>今天穿什麼</h2>
          <p>依文大即時氣象和今天行程，整理一套不狼狽的穿搭。</p>
        </div>
      </div>

      <section className="outfit-hero">
        <span className="pill">文大即時氣象</span>
        <h3>{tempText} {conditionText}</h3>
        <p>{plan.summary}</p>
        <button onClick={refresh}><Sparkles size={18} />重新整理建議</button>
      </section>

      <section className="control-card">
        <div className="section-head">
          <h3>建議穿搭</h3>
          <small>依目前條件</small>
        </div>
        <div className="outfit-list">
          <article>
            <strong>衣著</strong>
            <p>{plan.base.join(" + ")}</p>
          </article>
          <article>
            <strong>攜帶</strong>
            <p>{plan.carry.length ? plan.carry.join(" + ") : "不用特別多帶，保持輕便就好"}</p>
          </article>
        </div>
      </section>

      <section className="control-card">
        <div className="section-head">
          <h3>今天情境</h3>
          <small>勾選後即時更新</small>
        </div>
        <div className="outfit-options">
          {items.map(([key, title, helper]) => (
            <label className="option-card" key={key}>
              <input type="checkbox" checked={form[key]} onChange={(event) => update(key, event.target.checked)} />
              <span>
                <strong>{title}</strong>
                <small>{helper}</small>
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="control-card">
        <div className="section-head">
          <h3>提醒</h3>
          <small>山上版本</small>
        </div>
        <div className="outfit-notes">
          {plan.notes.map((note) => <p key={note}>{note}</p>)}
        </div>
      </section>
    </section>
  );
}

function BreakView({ form, setForm, plan, refresh }) {
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const durationOptions = [
    [30, "30 分鐘"],
    [60, "1 小時"],
    [120, "2 小時以上"],
  ];
  const stateOptions = [
    ["tired", "很累"],
    ["homework", "有作業"],
    ["exercise", "想運動"],
    ["chill", "想耍廢"],
    ["growth", "想提升自己"],
  ];

  return (
    <section className="break-workspace">
      <div className="page-title">
        <span className="page-icon"><Sprout size={22} /></span>
        <div>
          <h2>空堂要做什麼</h2>
          <p>把零碎時間拆成可以真的做到的小段，最後留時間走去教室。</p>
        </div>
      </div>

      <section className="break-hero">
        <span className="pill">空堂安排</span>
        <h3>{plan.title}</h3>
        <p>{plan.subtitle}</p>
        <button onClick={refresh}><Sparkles size={18} />重新安排</button>
      </section>

      <section className="control-card">
        <div className="section-head">
          <h3>空堂條件</h3>
          <small>選完即時更新</small>
        </div>
        <div className="segmented-field">
          <span>空堂時間</span>
          <div>
            {durationOptions.map(([value, label]) => (
              <button type="button" key={value} className={form.duration === value ? "selected" : ""} onClick={() => update("duration", value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="segmented-field">
          <span>目前狀態</span>
          <div>
            {stateOptions.map(([value, label]) => (
              <button type="button" key={value} className={form.state === value ? "selected" : ""} onClick={() => update("state", value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="control-card">
        <div className="section-head">
          <h3>建議安排</h3>
          <small>保留走路時間</small>
        </div>
        <div className="break-plan">
          {plan.schedule.map(([minutes, task], index) => (
            <article key={`${minutes}-${task}`}>
              <strong>{minutes} 分鐘</strong>
              <span>{task}</span>
              <em>{index + 1}</em>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}

function BudgetView({ form, setForm, plan, refresh }) {
  const update = (key, value) => setForm((current) => ({ ...current, [key]: Number(value) || 0 }));
  const fields = [
    ["balance", "目前餘額"],
    ["daysLeft", "距離下次領錢天數"],
    ["fixedCost", "固定支出"],
    ["mealPlans", "預計聚餐"],
    ["transport", "交通費"],
    ["emergency", "緊急預備金"],
  ];

  return (
    <section className="budget-workspace">
      <div className="page-title">
        <span className="page-icon"><PiggyBank size={22} /></span>
        <div>
          <h2>月底還能花多少</h2>
          <p>先扣掉必要支出和預備金，再算每天比較不會爆掉的金額。</p>
        </div>
      </div>

      <section className={`budget-hero budget-${plan.level}`}>
        <span className="pill">{plan.level}</span>
        <h3>每日安全預算 {plan.daily} 元</h3>
        <p>{plan.suggestion}</p>
        <button onClick={refresh}><Sparkles size={18} />重新計算</button>
      </section>

      <section className="budget-stats">
        <article><span>目前餘額</span><strong>{plan.balance}</strong></article>
        <article><span>必要支出</span><strong>{plan.required}</strong></article>
        <article><span>可用金額</span><strong>{plan.usable}</strong></article>
      </section>

      <section className="control-card">
        <div className="section-head">
          <h3>輸入金額</h3>
          <small>單位：元</small>
        </div>
        <div className="budget-form">
          {fields.map(([key, label]) => (
            <label key={key}>
              {label}
              <input type="number" min="0" value={form[key]} onChange={(event) => update(key, event.target.value)} />
            </label>
          ))}
        </div>
      </section>

      <section className="control-card">
        <div className="section-head">
          <h3>餐費建議</h3>
          <small>保留一點彈性</small>
        </div>
        <p className="budget-advice">
          建議餐費每天控制在 {plan.mealCap} 元內，並保留 {plan.emergency} 元作為緊急預備金。
        </p>
      </section>
    </section>
  );
}

function GroupView({ form, setForm, plan, refresh }) {
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const updateTask = (index, value) => setForm((current) => {
    const tasks = Array.isArray(current.tasks) ? [...current.tasks] : [];
    tasks[index] = value;
    return { ...current, tasks };
  });
  const updateMembers = (value) => setForm((current) => {
    const members = Math.max(1, Math.min(8, Number(value) || 1));
    const fallback = ["找資料與統計數據", "整理問題背景", current.needsSlides ? "製作簡報" : "整理書面資料", "結論與上台報告"];
    const tasks = Array.from({ length: members }, (_, index) => current.tasks?.[index] ?? fallback[index % fallback.length]);
    return { ...current, members, tasks };
  });

  return (
    <section className="group-workspace">
      <div className="page-title">
        <span className="page-icon"><UsersRound size={22} /></span>
        <div>
          <h2>小組報告救援</h2>
          <p>把主題拆成分工和時程，先讓每個人知道自己今天要做什麼。</p>
        </div>
      </div>

      <section className={`group-hero group-${plan.urgency}`}>
        <span className="pill">{plan.urgency}</span>
        <h3>{plan.title}</h3>
        <p>{plan.subtitle}</p>
        <button onClick={refresh}><Sparkles size={18} />重新拆分工</button>
      </section>

      <section className="control-card">
        <div className="section-head">
          <h3>報告資料</h3>
          <small>改完即時更新</small>
        </div>
        <div className="group-form">
          <label>報告主題<input value={form.topic} onChange={(event) => update("topic", event.target.value)} /></label>
          <div className="form-grid">
            <label>組員人數<input type="number" min="1" max="8" value={form.members} onChange={(event) => updateMembers(event.target.value)} /></label>
            <label>報告時間<input type="number" min="3" value={form.presentationMinutes} onChange={(event) => update("presentationMinutes", event.target.value)} /></label>
          </div>
          <label>截止日期<input type="date" value={form.dueDate} onChange={(event) => update("dueDate", event.target.value)} /></label>
          <label className="checkbox-line"><input type="checkbox" checked={form.needsSlides} onChange={(event) => update("needsSlides", event.target.checked)} />需要做簡報</label>
        </div>
      </section>

      <section className="control-card">
        <div className="section-head"><h3>工作分配</h3><small>{plan.tasks.length} 個人</small></div>
        <div className="group-list editable">
          {plan.tasks.map((item, index) => (
            <article key={item.name}>
              <strong>{item.name}</strong>
              <input value={item.task} onChange={(event) => updateTask(index, event.target.value)} />
            </article>
          ))}
        </div>
      </section>

      <section className="control-card">
        <div className="section-head"><h3>時程</h3><small>先求能交</small></div>
        <div className="group-timeline">
          {plan.timeline.map(([day, task]) => (
            <article key={`${day}-${task}`}>
              <strong>{day}</strong>
              <span>{task}</span>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}

function AssignmentView({
  assignments,
  rankedAssignments,
  form,
  setForm,
  addAssignment,
  toggleDone,
  removeAssignment,
  runAssignment,
}) {
  const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const top = rankedAssignments.find((item) => !item.done);

  return (
    <section className="assignment-workspace">
      <div className="page-title">
        <span className="page-icon"><BookOpenCheck size={22} /></span>
        <div>
          <h2>作業先做哪一個</h2>
          <p>用截止日期、時間、難度、占比和分組狀態計算優先順序。</p>
        </div>
      </div>

      <section className="assignment-hero">
        <span className="pill">{top ? "現在先做" : "需要作業"}</span>
        <h3>{top ? top.title : "先新增一份作業"}</h3>
        <p>{buildAssignmentReason(top)}</p>
        <div className="assignment-score">
          <strong>{top?.score ?? "--"}</strong>
          <span>優先分數</span>
        </div>
        <button onClick={runAssignment}><Sparkles size={18} />重新計算優先順序</button>
      </section>

      <section className="control-card">
        <div className="section-head"><h3>新增作業</h3><small>新增後保存</small></div>
        <form className="assignment-form" onSubmit={addAssignment}>
          <label>作業名稱<input value={form.title} onChange={(event) => updateForm("title", event.target.value)} placeholder="例如：資料庫作業" /></label>
          <div className="form-grid">
            <label>截止日期<input type="date" value={form.dueDate} onChange={(event) => updateForm("dueDate", event.target.value)} /></label>
            <label>預估小時<input type="number" min="0.5" step="0.5" value={form.hours} onChange={(event) => updateForm("hours", event.target.value)} /></label>
          </div>
          <div className="form-grid">
            <label>難度：{form.difficulty}/5<input type="range" min="1" max="5" value={form.difficulty} onChange={(event) => updateForm("difficulty", event.target.value)} /></label>
            <label>成績占比<input type="number" min="0" max="100" value={form.weight} onChange={(event) => updateForm("weight", event.target.value)} /></label>
          </div>
          <label className="checkbox-line"><input type="checkbox" checked={form.group} onChange={(event) => updateForm("group", event.target.checked)} />需要分組或組員配合</label>
          <button className="add-button" type="submit"><Plus size={18} />新增到作業清單</button>
        </form>
      </section>

      <section className="control-card">
        <div className="section-head"><h3>優先順序</h3><small>{assignments.filter((item) => !item.done).length} 件待完成</small></div>
        {rankedAssignments.length ? (
          <div className="assignment-list">
            {rankedAssignments.map((item, index) => (
              <AssignmentCard
                key={item.id}
                item={item}
                index={index}
                toggleDone={() => toggleDone(item.id)}
                removeAssignment={() => removeAssignment(item.id)}
              />
            ))}
          </div>
        ) : (
          <p className="empty-note">目前沒有作業。新增後會自動排出優先順序。</p>
        )}
      </section>
    </section>
  );
}

function AssignmentCard({ item, index, toggleDone, removeAssignment }) {
  return (
    <article className={`assignment-card ${item.done ? "done" : ""}`}>
      <button className="done-button" onClick={toggleDone} aria-label={item.done ? `取消完成 ${item.title}` : `完成 ${item.title}`}>
        <CheckCircle2 size={19} />
      </button>
      <div>
        <span className="assignment-rank">{item.done ? "完成" : `#${index + 1}`}</span>
        <h4>{item.title}</h4>
        <p>{buildAssignmentReason(item)}</p>
        <small>{item.group ? "分組作業" : "個人作業"} · {item.dueDate}</small>
      </div>
      <strong>{item.done ? "OK" : item.score}</strong>
      <button className="remove-button" onClick={removeAssignment} aria-label={`刪除 ${item.title}`}><Trash2 size={16} /></button>
    </article>
  );
}

function AttendanceView({
  form,
  setForm,
  courses,
  setCourses,
  selectedId,
  setSelectedId,
  persistCourses,
  risk,
  saved,
  setSaved,
  runAttendance,
}) {
  const updateForm = (key, value) => {
    setSaved(false);
    setForm((current) => ({ ...current, [key]: value }));
  };

  const saveAttendance = () => {
    const course = {
      ...form,
      id: selectedId ?? Date.now(),
      courseName: form.courseName.trim() || "未命名課程",
    };
    const nextCourses = courses.some((item) => item.id === course.id)
      ? courses.map((item) => item.id === course.id ? course : item)
      : [course, ...courses];
    setCourses(nextCourses);
    setForm(course);
    setSelectedId(course.id);
    persistCourses(nextCourses, course.id);
    setSaved(true);
    runAttendance();
  };

  const saveAsNewCourse = () => {
    const course = {
      ...form,
      id: Date.now(),
      courseName: form.courseName.trim() || "未命名課程",
    };
    const nextCourses = [course, ...courses];
    setCourses(nextCourses);
    setForm(course);
    setSelectedId(course.id);
    persistCourses(nextCourses, course.id);
    setSaved(true);
    runAttendance();
  };

  const selectCourse = (course) => {
    setForm(course);
    setSelectedId(course.id);
    setSaved(true);
    persistCourses(courses, course.id);
  };

  const newCourse = () => {
    setForm(defaultAttendanceForm);
    setSelectedId(null);
    setSaved(false);
  };

  const deleteCourse = (id) => {
    const nextCourses = courses.filter((course) => course.id !== id);
    const nextSelected = selectedId === id ? nextCourses[0]?.id ?? null : selectedId;
    setCourses(nextCourses);
    setSelectedId(nextSelected);
    if (selectedId === id) {
      setForm(nextCourses[0] ?? defaultAttendanceForm);
      setSaved(true);
    }
    persistCourses(nextCourses, nextSelected);
  };

  return (
    <section className="attendance-workspace">
      <div className="page-title">
        <span className="page-icon"><CalendarDays size={22} /></span>
        <div>
          <h2>出席風險計算器</h2>
          <p>不直接回答能不能翹課，而是把缺席率和規定風險算清楚。</p>
        </div>
      </div>

      <section className={`attendance-hero risk-${risk.level}`}>
        <span className="pill">風險：{risk.level}</span>
        <h3>{form.courseName}</h3>
        <p>{risk.recommendation}</p>
        <div className="risk-meter">
          <strong>{risk.riskScore}</strong>
          <span>風險分數</span>
        </div>
        <button onClick={runAttendance}><Sparkles size={18} />重新計算風險</button>
      </section>

      <section className="risk-grid">
        <article>
          <span>目前缺席率</span>
          <strong>{risk.currentAbsenceRate.toFixed(1)}%</strong>
        </article>
        <article>
          <span>今天再缺席後</span>
          <strong>{risk.afterAbsenceRate.toFixed(1)}%</strong>
        </article>
        <article>
          <span>老師規定上限</span>
          <strong>{form.absenceLimit}%</strong>
        </article>
      </section>

      <section className="control-card">
        <div className="section-head">
          <h3>課程資料</h3>
          <small className={saved ? "save-status saved" : "save-status unsaved"}>{saved ? "已保存" : "未保存"}</small>
        </div>
        <form className="attendance-form">
          <label>課程名稱<input value={form.courseName} onChange={(event) => updateForm("courseName", event.target.value)} /></label>
          <div className="form-grid">
            <label>總上課次數<input type="number" min="1" value={form.totalClasses} onChange={(event) => updateForm("totalClasses", event.target.value)} /></label>
            <label>已出席次數<input type="number" min="0" value={form.attendedClasses} onChange={(event) => updateForm("attendedClasses", event.target.value)} /></label>
          </div>
          <div className="form-grid">
            <label>已缺席次數<input type="number" min="0" value={form.absences} onChange={(event) => updateForm("absences", event.target.value)} /></label>
            <label>出席占比<input type="number" min="0" max="100" value={form.attendanceWeight} onChange={(event) => updateForm("attendanceWeight", event.target.value)} /></label>
          </div>
          <div className="form-grid">
            <label>缺席上限 %<input type="number" min="1" max="100" value={form.absenceLimit} onChange={(event) => updateForm("absenceLimit", event.target.value)} /></label>
            <label>重要程度：{form.importance}/5<input type="range" min="1" max="5" value={form.importance} onChange={(event) => updateForm("importance", event.target.value)} /></label>
          </div>
          <label className="checkbox-line"><input type="checkbox" checked={form.rollCallToday} onChange={(event) => updateForm("rollCallToday", event.target.checked)} />今天可能點名</label>
          <div className="form-actions">
            <button className="add-button" type="button" onClick={saveAttendance}><CheckCircle2 size={18} />保存目前課程</button>
            <button className="ghost-button" type="button" onClick={saveAsNewCourse}><Plus size={18} />另存為新課程</button>
          </div>
          <button className="text-button" type="button" onClick={newCourse}>清空表單新增新課程</button>
        </form>
      </section>

      <section className="control-card">
        <div className="section-head"><h3>已保存課程</h3><small>{courses.length} 門課</small></div>
        {courses.length ? (
          <div className="course-list">
            {courses.map((course) => {
              const courseRisk = calculateAttendanceRisk(course);
              return (
                <article className={`course-card ${selectedId === course.id ? "selected" : ""}`} key={course.id}>
                  <button className="course-main" type="button" onClick={() => selectCourse(course)}>
                    <span>{course.courseName}</span>
                    <small>缺席 {course.absences} 次 · 風險 {courseRisk.level}</small>
                  </button>
                  <strong>{courseRisk.afterAbsenceRate.toFixed(1)}%</strong>
                  <button className="remove-button" type="button" onClick={() => deleteCourse(course.id)} aria-label={`刪除 ${course.courseName}`}><Trash2 size={16} /></button>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="empty-note">尚未保存課程。填完上方資料後按「保存課程資料」，課程會出現在這裡。</p>
        )}
      </section>

      <section className="control-card">
        <div className="section-head"><h3>判斷原因</h3><small>不是鼓勵翹課</small></div>
        <div className="risk-reasons">
          <p>今天再缺席後，缺席率會變成 <strong>{risk.afterAbsenceRate.toFixed(1)}%</strong>。</p>
          <p>若以整學期 {form.totalClasses} 堂估算，投影缺席率約 <strong>{risk.projectedAbsenceRate.toFixed(1)}%</strong>。</p>
          <p>{form.rollCallToday ? "今天可能點名，風險會提高。" : "今天不一定點名，但仍要看課程重要程度。"}</p>
        </div>
      </section>
    </section>
  );
}

function FoodView({
  filters,
  setFilters,
  stores,
  typeOptions,
  locationOptions,
  storeTypes,
  storeLocations,
  form,
  setForm,
  addStore,
  removeStore,
  resetStores,
  csvText,
  setCsvText,
  csvMessage,
  importCsv,
  handleCsvFile,
  runFood,
  markAte,
  topThree,
  result,
  lastEaten,
}) {
  const updateFilter = (key, value) => setFilters((current) => ({ ...current, [key]: value }));
  const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  return (
    <section className="food-workspace">
      <div className="page-title">
        <span className="page-icon"><Soup size={22} /></span>
        <div>
          <h2>今天吃什麼</h2>
          <p>只從你新增的店家清單推薦，不亂推不存在的店。</p>
        </div>
      </div>

      <section className="result-card">
        <span className="pill">{result.tag}</span>
        <h3>{result.title}</h3>
        <p>{result.reason}</p>
        <div className="result-actions">
          <button onClick={runFood}><Sparkles size={18} />重新推薦</button>
          <button onClick={() => markAte(result.store)} disabled={!result.store}>我今天吃這家</button>
        </div>
      </section>

      {lastEaten && <p className="saved-note">最近記錄：{lastEaten.date} 吃了 {lastEaten.name}</p>}

      <section className="control-card">
        <div className="section-head"><h3>推薦條件</h3><small>{stores.length} 間店可用</small></div>
        <Segmented label="預算" options={["不限", 100, 150, 200]} value={filters.budget} suffix={(option) => option === "不限" ? "" : "元"} onChange={(value) => updateFilter("budget", value)} />
        <Segmented label="類型" options={typeOptions} value={filters.type} onChange={(value) => updateFilter("type", value)} />
        <Segmented label="地點" options={locationOptions} value={filters.location} onChange={(value) => updateFilter("location", value)} />
        <div className="inline-controls">
          <label><input type="checkbox" checked={filters.excludeRecent} onChange={(event) => updateFilter("excludeRecent", event.target.checked)} />排除昨天吃過</label>
          <label>幾個人<input className="number-input" type="number" min="1" value={filters.people} onChange={(event) => updateFilter("people", Number(event.target.value))} /></label>
        </div>
      </section>

      <section className="control-card">
        <div className="section-head"><h3>三選一</h3><small>依目前條件排序</small></div>
        {topThree.length ? (
          <div className="store-list compact">{topThree.map((store) => <StoreCard key={store.id} store={store} />)}</div>
        ) : (
          <p className="empty-note">目前沒有店家可以推薦，先新增或匯入 CSV。</p>
        )}
      </section>

      <section className="control-card">
        <div className="section-head"><h3>新增店家</h3><small>新增後保存</small></div>
        <form className="store-form" onSubmit={addStore}>
          <label>店名<input value={form.name} onChange={(event) => updateForm("name", event.target.value)} placeholder="例如：山上炒飯" /></label>
          <div className="form-grid">
            <label>
              類型
              <input
                list="store-type-options"
                value={form.type}
                onChange={(event) => updateForm("type", event.target.value)}
                placeholder="可自訂，例如：咖哩、飲料、宵夜"
              />
            </label>
            <label>
              地點
              <input
                list="store-location-options"
                value={form.location}
                onChange={(event) => updateForm("location", event.target.value)}
                placeholder="可自訂，例如：山上、後門"
              />
            </label>
          </div>
          <datalist id="store-type-options">
            {storeTypes.map((type) => <option key={type} value={type} />)}
          </datalist>
          <datalist id="store-location-options">
            {storeLocations.map((location) => <option key={location} value={location} />)}
          </datalist>
          <label>平均價格<input type="number" value={form.price} onChange={(event) => updateForm("price", event.target.value)} /></label>
          <label>喜好分數：{form.preference}<input type="range" min="0" max="100" value={form.preference} onChange={(event) => updateForm("preference", event.target.value)} /></label>
          <button className="add-button" type="submit"><Plus size={18} />新增到店家清單</button>
        </form>
      </section>

      <section className="control-card">
        <div className="section-head"><h3>CSV 匯入</h3><small>可選檔或貼上</small></div>
        <div className="csv-import">
          <label className="file-import">
            <input type="file" accept=".csv,text/csv" onChange={handleCsvFile} />
            選擇 CSV 檔案
          </label>
          <span className="csv-divider">或貼上 CSV 內容</span>
          <textarea
            value={csvText}
            onChange={(event) => setCsvText(event.target.value)}
            placeholder={csvExample}
            rows={7}
          />
          <p>會依 CSV 標題讀取欄位，重新匯入會用新清單覆蓋舊清單。</p>
          {csvMessage && <strong>{csvMessage}</strong>}
          <button className="add-button" type="button" onClick={importCsv}>用 CSV 更新店家</button>
        </div>
      </section>

      <section className="control-card">
        <div className="section-head">
          <h3>我的店家清單</h3>
          <button onClick={resetStores}><RotateCcw size={14} /> 重置範例</button>
        </div>
        {stores.length ? (
          <div className="store-list">{stores.map((store) => <StoreCard key={store.id} store={store} onRemove={() => removeStore(store.id)} removable />)}</div>
        ) : (
          <p className="empty-note">店家清單是空的。匯入 CSV 後，推薦條件和三選一會跟著更新。</p>
        )}
      </section>
    </section>
  );
}

function Segmented({ label, options, value, suffix = "", onChange }) {
  return (
    <div className="segmented-field">
      <span>{label}</span>
      <div>{options.map((option) => {
        const optionSuffix = typeof suffix === "function" ? suffix(option) : suffix;
        return <button className={value === option ? "selected" : ""} key={option} onClick={() => onChange(option)} type="button">{option}{optionSuffix}</button>;
      })}</div>
    </div>
  );
}

function StoreCard({ store, onRemove, removable = false }) {
  return (
    <article className="store-card">
      <span className="store-mark"><Soup size={18} /></span>
      <div>
        <h4>{store.name}</h4>
        <p>{store.type} · ${store.price} · {store.location}</p>
        <small>喜好 {store.preference} 分 {store.recent ? "· 最近吃過" : ""}</small>
      </div>
      {typeof store.score === "number" && <strong>{store.score}</strong>}
      {removable && <button className="remove-button" onClick={onRemove} aria-label={`刪除 ${store.name}`}><Trash2 size={16} /></button>}
    </article>
  );
}

