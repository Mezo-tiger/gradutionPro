import { nextId } from './ids';

// Conversations between an account and the Maritime Support Centre. Until the back end is connected, they are kept in the
// saved state of this browser only. A support message is recorded here; no reply comes from the centre in this version.
export interface ConversationMessage {
  from: 'user' | 'support';
  text: string;
  at: string;
}

export interface Conversation {
  id: string;
  ownerId: string;
  subject: string;
  applicationId: string | null;
  status: 'Open' | 'Resolved';
  createdAt: string;
  messages: ConversationMessage[];
}

export const MESSAGE_LIMITS = { subjectMin: 3, subjectMax: 120, bodyMin: 10, bodyMax: 2000 } as const;

export function conversationsOf(state: Record<string, unknown>, ownerId: string | undefined): Conversation[] {
  if (!ownerId) return [];
  const all = (state['messages'] as Conversation[] | undefined) ?? [];
  return all.filter(item => item.ownerId === ownerId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function openConversation(
  state: Record<string, unknown>,
  input: { ownerId: string; subject: string; applicationId: string | null; message: string; now?: Date },
): Conversation {
  const subject = input.subject.trim();
  const body = input.message.trim();
  if (subject.length < MESSAGE_LIMITS.subjectMin) throw new Error(`Enter a subject of at least ${MESSAGE_LIMITS.subjectMin} characters.`);
  if (subject.length > MESSAGE_LIMITS.subjectMax) throw new Error(`The subject must be ${MESSAGE_LIMITS.subjectMax} characters or fewer.`);
  if (body.length < MESSAGE_LIMITS.bodyMin) throw new Error(`Write a message of at least ${MESSAGE_LIMITS.bodyMin} characters.`);
  if (body.length > MESSAGE_LIMITS.bodyMax) throw new Error(`The message must be ${MESSAGE_LIMITS.bodyMax} characters or fewer.`);
  const now = (input.now ?? new Date()).toISOString();
  const list = (state['messages'] as Conversation[] | undefined) ?? [];
  const conversation: Conversation = {
    id: nextId('CNV', list), ownerId: input.ownerId, subject, applicationId: input.applicationId, status: 'Open', createdAt: now,
    messages: [{ from: 'user', text: body, at: now }],
  };
  state['messages'] = [...list, conversation];
  return conversation;
}

export function replyConversation(state: Record<string, unknown>, id: string, ownerId: string, text: string, now: Date = new Date()): void {
  const body = text.trim();
  if (body.length < MESSAGE_LIMITS.bodyMin) throw new Error(`Write a reply of at least ${MESSAGE_LIMITS.bodyMin} characters.`);
  if (body.length > MESSAGE_LIMITS.bodyMax) throw new Error(`The reply must be ${MESSAGE_LIMITS.bodyMax} characters or fewer.`);
  const list = (state['messages'] as Conversation[] | undefined) ?? [];
  const conversation = list.find(item => item.id === id && item.ownerId === ownerId);
  if (!conversation) throw new Error('This conversation is not available to your account.');
  if (conversation.status !== 'Open') throw new Error('This conversation is resolved. Open a new request for a new question.');
  conversation.messages.push({ from: 'user', text: body, at: now.toISOString() });
}
