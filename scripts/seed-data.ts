import {
  CATEGORIES,
  DEMO_ACCOUNTS,
  SLA_TARGET_MS,
} from "@/lib/constants";
import { calculateDueAt } from "@/lib/sla";
import type {
  TicketCategory,
  TicketEventType,
  TicketPriority,
  TicketStatus,
} from "@/types";

export interface GeneratedComment {
  authorId: string;
  body: string;
  isInternal: boolean;
  createdAt: Date;
}

export interface GeneratedEvent {
  actorId: string;
  eventType: TicketEventType;
  oldValue: string | null;
  newValue: string | null;
  reason: string | null;
  createdAt: Date;
}

export interface GeneratedTicket {
  title: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  requesterId: string;
  assigneeId: string | null;
  createdAt: Date;
  updatedAt: Date;
  dueAt: Date;
  resolvedAt: Date | null;
  closedAt: Date | null;
  comments: GeneratedComment[];
  events: GeneratedEvent[];
}

/**
 * Deterministic Mulberry32 PRNG for reproducible synthetic demo datasets.
 */
function createRng(seed: number) {
  let state = seed >>> 0;
  return function next(): number {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TEMPLATES: Record<
  TicketCategory,
  Array<{ title: string; description: string; resolution: string }>
> = {
  Hardware: [
    {
      title: "USB-C docking station drops external display",
      description:
        "Dual monitor setup connected through the desk dock blanks out every 15 minutes during calls.",
      resolution:
        "Updated dock DisplayLink firmware and replaced faulty USB-C cable.",
    },
    {
      title: "Laptop battery drains rapidly while asleep",
      description:
        "Workstation battery drops from 90% to 10% overnight even with lid closed.",
      resolution:
        "Disabled Wake-on-USB in BIOS and calibrated power management profile.",
    },
    {
      title: "Wireless keyboard intermittent key repeat",
      description:
        "Bluetooth keyboard registers double keystrokes on desk 4B.",
      resolution:
        "Replaced USB receiver dongle and re-paired keyboard firmware.",
    },
    {
      title: "Headset microphone not detected in meeting app",
      description:
        "Audio output works but built-in boom mic shows no input level.",
      resolution:
        "Reset USB audio device driver and re-enabled microphone privacy access.",
    },
  ],
  Software: [
    {
      title: "Spreadsheet desktop license prompts for reactivation",
      description:
        "Opening monthly inventory sheets triggers an expired subscription modal.",
      resolution:
        "Refreshed floating volume license token and cleared cached credentials.",
    },
    {
      title: "PDF editor crashes when combining large reports",
      description:
        "Application closes unexpectedly when merging files above 40 pages.",
      resolution:
        "Upgraded PDF suite to patched build 24.4 and cleared temp spooler.",
    },
    {
      title: "Calendar sync lags behind shared team updates",
      description:
        "Newly scheduled room bookings take over two hours to appear in desktop client.",
      resolution:
        "Rebuilt local calendar OST cache and verified background sync interval.",
    },
    {
      title: "Code editor extension host high CPU usage",
      description:
        "Laptop fan spins up continuously whenever project workspace is opened.",
      resolution:
        "Pinned conflicting linter extension and excluded build artifacts from watcher.",
    },
  ],
  Network: [
    {
      title: "Remote VPN disconnects after idle screen lock",
      description:
        "Tunnel drops immediately whenever workstation locks and requires full reconnect.",
      resolution:
        "Enabled keep-alive gateway profile and updated VPN client to v5.2.",
    },
    {
      title: "Conference room Wi-Fi packet loss during video calls",
      description:
        "Audio stutters and screen share freezes in Meeting Room Cedar.",
      resolution:
        "Adjusted AP channel width and moved room SSID to 5GHz band.",
    },
    {
      title: "Internal staging portal unreachable over office LAN",
      description:
        "Browser returns DNS_PROBE_FINISHED_NXDOMAIN on wired desk port.",
      resolution:
        "Flushed stale local DNS resolver cache and updated DHCP DNS order.",
    },
    {
      title: "Slow file transfer to shared NAS volume",
      description:
        "Copying 500MB design archive stalls below 2 MB/s on Ethernet.",
      resolution:
        "Replaced degraded wall patch cable and verified 1Gbps link negotiation.",
    },
  ],
  Printer: [
    {
      title: "East wing multifunction printer reports Tray 2 jam",
      description:
        "Printer halts every print job with jam code E-04 despite empty tray.",
      resolution:
        "Cleaned pickup roller sensor and reset fuser jam counter.",
    },
    {
      title: "Double-sided printing produces faint streaks",
      description:
        "Vertical toner lines appear on duplex handouts from Printer B2.",
      resolution:
        "Replaced imaging drum unit and ran full calibration cycle.",
    },
    {
      title: "Cannot locate floor 2 colour printer in print dialog",
      description:
        "New workstation only lists PDF printer after OS update.",
      resolution:
        "Installed signed Universal Print driver and mapped IPP queue.",
    },
    {
      title: "Badge release print queue stuck on pending",
      description:
        "Jobs queued from laptop never appear after tapping staff card.",
      resolution:
        "Restarted print spooler service and cleared stalled job #418.",
    },
  ],
  Account: [
    {
      title: "MFA authenticator prompt loops during SSO sign-in",
      description:
        "Approving push notification redirects back to login screen repeatedly.",
      resolution:
        "Synchronized user MFA token drift and cleared stale SSO session.",
    },
    {
      title: "New starter lacks read access to Finance Reports drive",
      description:
        "Account setup completed yesterday but shared folder shows Access Denied.",
      resolution:
        "Added user to synthetic-finance-readers group and verified ACL propagation.",
    },
    {
      title: "Password expiry notice persists after password update",
      description:
        "Updated credentials this morning but portal banner still warns of expiry.",
      resolution:
        "Forced directory attribute sync across secondary identity replica.",
    },
    {
      title: "Distribution list missing external vendor reply permissions",
      description:
        "Support alias rejects automated status updates from ticketing sandbox.",
      resolution:
        "Updated synthetic alias delivery settings and verified test message.",
    },
  ],
};

const INTERNAL_NOTES = [
  "Checked telemetry logs; reproducing pattern from two other desks on the same switch.",
  "Escalated hardware replacement request to spares inventory; awaiting asset tag.",
  "Verified user group membership in directory; propagation delay suspected.",
  "Tested workaround in sandbox VM before applying fix to workstation.",
];

const REQUESTER_FOLLOWUPS = [
  "Thanks for checking — let me know if you need me to restart or share logs.",
  "This happens most often right after waking the laptop in the morning.",
  "Confirmed the issue is still occurring on a second browser profile as well.",
];

const REOPEN_REASONS = [
  "Issue came back the next morning after a full reboot.",
  "Primary symptom stopped, but secondary monitor still flickers.",
  "Permissions work on web portal, still failing on desktop sync client.",
];

export function generateDemoTickets(
  referenceNow: Date = new Date(),
  seed: number = 20261126,
  totalCount: number = 200
): GeneratedTicket[] {
  const rng = createRng(seed);
  const requesters = DEMO_ACCOUNTS.filter((a) => a.role === "requester");
  const technicians = DEMO_ACCOUNTS.filter((a) => a.role === "technician");

  const pick = <T>(arr: readonly T[]): T =>
    arr[Math.floor(rng() * arr.length)];
  const randInt = (min: number, max: number) =>
    Math.floor(rng() * (max - min + 1)) + min;

  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;
  const results: GeneratedTicket[] = [];

  for (let i = 0; i < totalCount; i++) {
    const category = CATEGORIES[i % CATEGORIES.length];
    const template = TEMPLATES[category][i % TEMPLATES[category].length];
    const requester = requesters[i % requesters.length];
    const tech = technicians[i % technicians.length];
    const techAlt = technicians[(i + 1) % technicians.length];

    // Pick priority with realistic distribution (more P3/P2 than P1/P4)
    const pRoll = rng();
    const priority: TicketPriority =
      pRoll < 0.14 ? "P1" : pRoll < 0.42 ? "P2" : pRoll < 0.82 ? "P3" : "P4";
    const targetMs = SLA_TARGET_MS[priority];

    // Reserve first 32 tickets for guaranteed edge states relative to referenceNow:
    // 0..7   => open / in_progress DUE SOON (<= 25% SLA remaining)
    // 8..17  => open / in_progress BREACHED (unresolved, past dueAt)
    // 18..25 => open / in_progress ON TRACK
    // 26..31 => reopened (resolved -> in_progress)
    // 32..199 => historical resolved & closed spread across last 90 days (met + missed)
    let createdAt: Date;
    let status: TicketStatus;
    let assigneeId: string | null = null;
    let resolvedAt: Date | null = null;
    let closedAt: Date | null = null;
    let isReopened = false;

    if (i < 8) {
      // Due soon: remaining between 8% and 22% of targetMs
      const remainingMs = Math.round(targetMs * (0.08 + rng() * 0.14));
      const elapsedMs = targetMs - remainingMs;
      createdAt = new Date(referenceNow.getTime() - elapsedMs);
      status = i % 2 === 0 ? "open" : "in_progress";
      assigneeId = status === "in_progress" ? tech.id : rng() < 0.5 ? tech.id : null;
    } else if (i < 18) {
      // Unresolved breached: elapsed between 1.1x and 2.4x targetMs
      const elapsedMs = Math.round(targetMs * (1.1 + rng() * 1.3));
      createdAt = new Date(referenceNow.getTime() - elapsedMs);
      status = i % 3 === 0 ? "open" : "in_progress";
      assigneeId = status === "in_progress" ? tech.id : null;
    } else if (i < 26) {
      // Unresolved on-track: remaining > 40% of targetMs
      const elapsedMs = Math.round(targetMs * (0.1 + rng() * 0.45));
      createdAt = new Date(referenceNow.getTime() - elapsedMs);
      status = i % 2 === 0 ? "open" : "in_progress";
      assigneeId = status === "in_progress" ? tech.id : null;
    } else if (i < 32) {
      // Reopened: currently in_progress, created 2-6 days ago
      const ageDays = 2 + (i % 5);
      createdAt = new Date(
        referenceNow.getTime() - ageDays * DAY - randInt(1, 8) * HOUR
      );
      status = "in_progress";
      assigneeId = tech.id;
      isReopened = true;
    } else {
      // Historical resolved/closed across last 89 days (leave recent 0..89d spread)
      const daysAgo = randInt(0, 89);
      const offsetWithinDay = randInt(1, 20) * HOUR + randInt(0, 59) * 60_000;
      const candidateCreated = new Date(
        referenceNow.getTime() - daysAgo * DAY - offsetWithinDay
      );
      createdAt = candidateCreated;
      assigneeId = tech.id;

      // ~78% met SLA, ~22% missed SLA
      const shouldMeet = rng() < 0.78;
      const resolutionDuration = shouldMeet
        ? Math.round(targetMs * (0.15 + rng() * 0.78))
        : Math.round(targetMs * (1.08 + rng() * 0.9));

      const candidateResolved = new Date(createdAt.getTime() + resolutionDuration);
      if (candidateResolved.getTime() > referenceNow.getTime()) {
        // Clamp to before referenceNow while keeping realistic duration
        resolvedAt = new Date(
          createdAt.getTime() +
            Math.max(
              15 * 60_000,
              Math.floor((referenceNow.getTime() - createdAt.getTime()) * 0.7)
            )
        );
      } else {
        resolvedAt = candidateResolved;
      }

      // ~70% of completed tickets are closed, ~30% stay resolved
      if (rng() < 0.7) {
        status = "closed";
        const closeDelay = randInt(1, 18) * HOUR;
        const candidateClosed = new Date(resolvedAt.getTime() + closeDelay);
        closedAt =
          candidateClosed.getTime() <= referenceNow.getTime()
            ? candidateClosed
            : new Date(
                Math.min(referenceNow.getTime(), resolvedAt.getTime() + 10 * 60_000)
              );
      } else {
        status = "resolved";
      }
    }

    const dueAt = calculateDueAt(createdAt, priority);
    const comments: GeneratedComment[] = [];
    const events: GeneratedEvent[] = [];

    // 1. Creation event
    events.push({
      actorId: requester.id,
      eventType: "ticket_created",
      oldValue: null,
      newValue: "open",
      reason: null,
      createdAt,
    });

    let cursorMs = createdAt.getTime() + 5 * 60_000;
    const clampTime = (ms: number) =>
      new Date(Math.min(ms, referenceNow.getTime() - 1000));

    // 2. Priority change if not P3
    if (priority !== "P3") {
      const tPrio = clampTime(cursorMs);
      events.push({
        actorId: tech.id,
        eventType: "priority_change",
        oldValue: "P3",
        newValue: priority,
        reason: null,
        createdAt: tPrio,
      });
      cursorMs += 5 * 60_000;
    }

    // 3. Assignment event if assigned
    if (assigneeId) {
      const assigneeName =
        technicians.find((t) => t.id === assigneeId)?.name ?? tech.name;
      events.push({
        actorId: tech.id,
        eventType: "assignment_change",
        oldValue: "Unassigned",
        newValue: assigneeName,
        reason: null,
        createdAt: clampTime(cursorMs),
      });
      cursorMs += 5 * 60_000;
    }

    // 4. Transition open -> in_progress if started
    if (status !== "open") {
      events.push({
        actorId: tech.id,
        eventType: "status_change",
        oldValue: "open",
        newValue: "in_progress",
        reason: null,
        createdAt: clampTime(cursorMs),
      });
      cursorMs += 10 * 60_000;
    }

    // 5. Optional public follow-up & internal note
    if (i % 3 === 0) {
      const tPub = clampTime(cursorMs);
      comments.push({
        authorId: requester.id,
        body: pick(REQUESTER_FOLLOWUPS),
        isInternal: false,
        createdAt: tPub,
      });
      events.push({
        actorId: requester.id,
        eventType: "comment_added",
        oldValue: null,
        newValue: "public",
        reason: null,
        createdAt: tPub,
      });
      cursorMs += 5 * 60_000;
    }

    if (assigneeId && i % 2 === 0) {
      const tInt = clampTime(cursorMs);
      comments.push({
        authorId: techAlt.id,
        body: pick(INTERNAL_NOTES),
        isInternal: true,
        createdAt: tInt,
      });
      events.push({
        actorId: techAlt.id,
        eventType: "comment_added",
        oldValue: null,
        newValue: "internal",
        reason: null,
        createdAt: tInt,
      });
      cursorMs += 5 * 60_000;
    }

    // 6. Reopened path: in_progress -> resolved -> in_progress
    if (isReopened) {
      const firstResolved = clampTime(createdAt.getTime() + 6 * HOUR);
      comments.push({
        authorId: tech.id,
        body: template.resolution,
        isInternal: false,
        createdAt: firstResolved,
      });
      events.push({
        actorId: tech.id,
        eventType: "comment_added",
        oldValue: null,
        newValue: "public",
        reason: null,
        createdAt: firstResolved,
      });
      events.push({
        actorId: tech.id,
        eventType: "status_change",
        oldValue: "in_progress",
        newValue: "resolved",
        reason: null,
        createdAt: firstResolved,
      });

      const reopenedAt = clampTime(firstResolved.getTime() + 4 * HOUR);
      events.push({
        actorId: requester.id,
        eventType: "status_change",
        oldValue: "resolved",
        newValue: "in_progress",
        reason: pick(REOPEN_REASONS),
        createdAt: reopenedAt,
      });
    }

    // 7. Resolved / Closed path
    if ((status === "resolved" || status === "closed") && resolvedAt) {
      comments.push({
        authorId: tech.id,
        body: template.resolution,
        isInternal: false,
        createdAt: resolvedAt,
      });
      events.push({
        actorId: tech.id,
        eventType: "comment_added",
        oldValue: null,
        newValue: "public",
        reason: null,
        createdAt: resolvedAt,
      });
      events.push({
        actorId: tech.id,
        eventType: "status_change",
        oldValue: "in_progress",
        newValue: "resolved",
        reason: null,
        createdAt: resolvedAt,
      });

      if (status === "closed" && closedAt) {
        events.push({
          actorId: i % 2 === 0 ? requester.id : tech.id,
          eventType: "status_change",
          oldValue: "resolved",
          newValue: "closed",
          reason: null,
          createdAt: closedAt,
        });
      }
    }

    const updatedAt =
      closedAt ??
      resolvedAt ??
      events[events.length - 1]?.createdAt ??
      createdAt;

    results.push({
      title: `${template.title} (#${i + 1})`,
      description: template.description,
      category,
      priority,
      status,
      requesterId: requester.id,
      assigneeId,
      createdAt,
      updatedAt,
      dueAt,
      resolvedAt,
      closedAt,
      comments,
      events,
    });
  }

  return results;
}
