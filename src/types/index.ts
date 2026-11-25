import type {
  Role,
  TicketCategory,
  TicketEventType,
  TicketPriority,
  TicketStatus,
} from "@/lib/constants";

export type {
  Role,
  TicketCategory,
  TicketEventType,
  TicketPriority,
  TicketStatus,
};

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  isDemoAccount: boolean;
}

export interface TicketAuthContext {
  id: number;
  requesterId: string;
  assigneeId: string | null;
  status: TicketStatus;
}
