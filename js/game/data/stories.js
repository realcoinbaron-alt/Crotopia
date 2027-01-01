/**
 * Pure Greek-flavor island story quest templates (12 templates).
 * Troop & resource costs scale dynamically with player power.
 */

export const STORY_TEMPLATES = [
  {
    id: "black_plague",
    title: "Black Plague on {island}",
    icon: "☠️",
    bannerColor: "#4a2c38",
    story: "A dark fever has struck the hamlets of {island}. The elders beg for disciplined soldiers to help bury the dead and enforce a quarantine before the sickness spreads.",
    options: [
      { id: "bury_dead", label: "Send {troops} troops to help (15m)", kind: "troops", troopMult: 1.0, durationSec: 900, rewardBooster: "build_boost" },
      { id: "send_healers", label: "Fund temple healers ({silver} silver)", kind: "resource", resource: "silver", resMult: 1.0, rewardBooster: "favor_boost" },
    ],
  },
  {
    id: "summer_drought",
    title: "Scorching Drought on {island}",
    icon: "☀️",
    bannerColor: "#7a4e1c",
    story: "Wells across {island} have dried under Helios's relentless glare. Without emergency irrigation channels, the olive groves will wither.",
    options: [
      { id: "dig_channels", label: "Send {troops} troops to dig canals (15m)", kind: "troops", troopMult: 1.0, durationSec: 900, rewardBooster: "production_boost" },
      { id: "ship_timber", label: "Send {wood} wood for aqueducts", kind: "resource", resource: "wood", resMult: 1.0, rewardBooster: "build_boost" },
    ],
  },
  {
    id: "aegean_shipwreck",
    title: "Shipwreck off {island}",
    icon: "⛵",
    bannerColor: "#1d4e6b",
    story: "A storm-tossed Phoenician merchantman ran aground on {island}'s outer reef, its bronze-clad weapons cargo still intact in the surf.",
    options: [
      { id: "salvage_reef", label: "Send {troops} troops to salvage (12m)", kind: "troops", troopMult: 0.9, durationSec: 720, rewardBooster: "attack_boost" },
    ],
  },
  {
    id: "dionysus_festival",
    title: "Festival of Dionysus on {island}",
    icon: "🍇",
    bannerColor: "#5c2751",
    story: "The vineyard towns of {island} prepare a grand festival of Dionysus and ask for your patronage to bless the harvest.",
    options: [
      { id: "sponsor_wine", label: "Sponsor with {silver} silver", kind: "resource", resource: "silver", resMult: 0.9, rewardBooster: "production_boost" },
      { id: "festival_guard", label: "Send {troops} guards for the parade (10m)", kind: "troops", troopMult: 0.8, durationSec: 600, rewardBooster: "recruit_boost" },
    ],
  },
  {
    id: "pirate_raid",
    title: "Corsairs Raid {island}",
    icon: "🏴‍☠️",
    bannerColor: "#6e2222",
    story: "Cilician pirates have beached their longboats near a fishing village on {island}! The villagers cannot hold them off alone.",
    options: [
      { id: "repel_pirates", label: "Send {troops} troops to drive them out (12m)", kind: "troops", troopMult: 1.1, durationSec: 720, rewardBooster: "attack_boost" },
      { id: "ransom_village", label: "Pay {silver} silver to spare the cove", kind: "resource", resource: "silver", resMult: 1.1, rewardBooster: "production_boost" },
    ],
  },
  {
    id: "earthquake",
    title: "Poseidon's Tremor on {island}",
    icon: "🌋",
    bannerColor: "#5c3b28",
    story: "A sudden tremor rattled {island}, cracking retaining walls and toppling storehouses across the hillside.",
    options: [
      { id: "send_stone", label: "Send {stone} stone for repairs", kind: "resource", resource: "stone", resMult: 1.0, rewardBooster: "build_boost" },
      { id: "send_masons", label: "Send {troops} troops to clear rubble (15m)", kind: "troops", troopMult: 1.0, durationSec: 900, rewardBooster: "favor_boost" },
    ],
  },
  {
    id: "oracle_riddle",
    title: "The Pythia's Riddle on {island}",
    icon: "🔮",
    bannerColor: "#332a63",
    story: "A veiled oracle visits {island} and asks: 'What walks on four legs at dawn, two at noon, and three at dusk?' Answer wisely for a divine boon.",
    options: [
      { id: "answer_man", label: "Answer: 'Mankind'", kind: "riddle", rewardBooster: "favor_boost" },
      { id: "offer_tribute", label: "Offer {silver} silver for a war blessing", kind: "resource", resource: "silver", resMult: 0.8, rewardBooster: "recruit_boost" },
    ],
  },
  {
    id: "lost_herd",
    title: "Lost Sacred Herd on {island}",
    icon: "🐂",
    bannerColor: "#3e5928",
    story: "A herd of white temple cattle strayed into the highland ravines of {island} before the solstice sacrifice.",
    options: [
      { id: "scout_hills", label: "Send {troops} scouts into the hills (10m)", kind: "troops", troopMult: 0.8, durationSec: 600, rewardBooster: "favor_boost" },
      { id: "build_pens", label: "Send {wood} wood for new pens", kind: "resource", resource: "wood", resMult: 0.9, rewardBooster: "production_boost" },
    ],
  },
  {
    id: "wedding_guards",
    title: "Archon's Wedding on {island}",
    icon: "💍",
    bannerColor: "#755a1e",
    story: "Two prominent families on {island} are uniting in marriage and request an armored escort along the coastal road.",
    options: [
      { id: "honor_guard", label: "Send {troops} honor guards (12m)", kind: "troops", troopMult: 0.9, durationSec: 720, rewardBooster: "recruit_boost" },
      { id: "wedding_gift", label: "Gift {silver} silver to the couple", kind: "resource", resource: "silver", resMult: 0.9, rewardBooster: "build_boost" },
    ],
  },
  {
    id: "olive_harvest",
    title: "Sacred Olive Grove of {island}",
    icon: "🫒",
    bannerColor: "#36572b",
    story: "Athena's ancient olive grove on {island} is heavy with fruit, and autumn squalls are gathering on the horizon.",
    options: [
      { id: "harvest_hands", label: "Send {troops} troops to help harvest (12m)", kind: "troops", troopMult: 0.9, durationSec: 720, rewardBooster: "production_boost" },
    ],
  },
  {
    id: "stranded_trireme",
    title: "Stranded Trireme at {island}",
    icon: "🔱",
    bannerColor: "#1f4763",
    story: "A friendly Greek trireme limped into {island}'s bay with splintered oars and a cracked hull.",
    options: [
      { id: "supply_timber", label: "Donate {wood} wood for hull repairs", kind: "resource", resource: "wood", resMult: 1.0, rewardBooster: "attack_boost" },
      { id: "repair_crew", label: "Send {troops} troops to assist crew (15m)", kind: "troops", troopMult: 1.0, durationSec: 900, rewardBooster: "build_boost" },
    ],
  },
  {
    id: "agora_symposium",
    title: "Philosophers' Symposium on {island}",
    icon: "📜",
    bannerColor: "#4f3e26",
    story: "Traveling scholars have gathered in the agora of {island} and seek patronage to transcribe rare architectural scrolls.",
    options: [
      { id: "fund_scrolls", label: "Sponsor with {silver} silver", kind: "resource", resource: "silver", resMult: 0.85, rewardBooster: "build_boost" },
      { id: "escort_scholars", label: "Send {troops} guards to escort them (10m)", kind: "troops", troopMult: 0.8, durationSec: 600, rewardBooster: "favor_boost" },
    ],
  },
];
