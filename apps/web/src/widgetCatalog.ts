import type { WidgetKind } from "@tikwiwid/shared"

export const meta: Record<WidgetKind, { name: string; description: string; category: string }> = {
  alert: { name: "Alert Box", description: "Follower, subscriber, gift and donations", category: "Alerts" },
  chat: { name: "Chat Box", description: "Live platform chat", category: "Chat" },
  "event-list": { name: "Event List", description: "Chronological stream activity", category: "Engagement" },
  "donation-goal": { name: "Donation Goal", description: "Donation progress", category: "Goals" },
  "follower-goal": { name: "Follower Goal", description: "Follower target", category: "Goals" },
  "subscriber-goal": { name: "Subscriber Goal", description: "Subscriber milestone", category: "Goals" },
  "tip-jar": { name: "Donation Alert", description: "Donation notification", category: "Alerts" },
  "stream-boss": { name: "Stream Boss", description: "Activity-driven boss battle", category: "Interactive" },
  "media-share": { name: "Media Share", description: "Sound and video requests", category: "Media Share" },
  polling: { name: "Polling", description: "Viewer voting", category: "Interactive" },
  "viewer-count": { name: "Viewer Count", description: "Live viewer indicator", category: "Utilities" },
  "sponsor-banner": {
    name: "Sponsor Banner",
    description: "Rotating partner identity",
    category: "Utilities",
  },
  music: {name:"Now Playing", description:"Authorized track metadata",category:"Music"},
  leaderboard:{name:"Supporter rankings",description:"Donation totals by supporter",category:"Leaderboards"},
  "gift-goal":{name:"Gift Goal",description:"Session gift milestones",category:"Goals"},
  "recent-supporter":{name:"Recent Supporter",description:"Latest donation",category:"Supporters"},
  custom: { name: "Custom Widget", description: "HTML, CSS and JavaScript", category: "Custom Widgets" },
}
