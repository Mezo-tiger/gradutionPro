import { conversationsOf, openConversation, replyConversation } from './messages';

describe('messages and support conversations', () => {
  it('opens a conversation for the account, with its first message', () => {
    const state: Record<string, unknown> = { messages: [] };
    const c = openConversation(state, { ownerId: 'own-1', subject: 'Registration help', applicationId: null, message: 'I need the list of documents for a new vessel.' });
    expect(c.status).toBe('Open');
    expect(c.messages.length).toBe(1);
    expect(conversationsOf(state, 'own-1').length).toBe(1);
    expect(conversationsOf(state, 'own-2').length).toBe(0);
  });

  it('refuses a short subject or message, and stores nothing', () => {
    const state: Record<string, unknown> = { messages: [] };
    expect(() => openConversation(state, { ownerId: 'own-1', subject: 'no', applicationId: null, message: 'I need the list of documents.' })).toThrowError(/subject/);
    expect(() => openConversation(state, { ownerId: 'own-1', subject: 'Help', applicationId: null, message: 'short' })).toThrowError(/message/);
    expect((state['messages'] as unknown[]).length).toBe(0);
  });

  it('adds a reply to an open conversation only for its owner', () => {
    const state: Record<string, unknown> = { messages: [] };
    const c = openConversation(state, { ownerId: 'own-1', subject: 'Registration help', applicationId: null, message: 'I need the list of documents.' });
    replyConversation(state, c.id, 'own-1', 'Thank you, that answers it.');
    expect(conversationsOf(state, 'own-1')[0].messages.length).toBe(2);
    expect(() => replyConversation(state, c.id, 'own-2', 'Hello there friend.')).toThrowError(/not available/);
  });
});
