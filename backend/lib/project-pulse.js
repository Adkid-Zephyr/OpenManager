import { createHash } from 'crypto';

export const EMPTY_FOCUS = Object.freeze({
  outcome: '',
  nextAction: '',
  blocker: '',
  updatedAt: null
});

function clean(value, limit = 500) {
  return String(value || '').replace(/\r/g, '').trim().slice(0, limit);
}

export function normalizeFocus(value = {}) {
  return {
    outcome: clean(value.outcome),
    nextAction: clean(value.nextAction),
    blocker: clean(value.blocker),
    updatedAt: value.updatedAt || null
  };
}

export function memoryCandidateId(candidate) {
  const input = [candidate?.type, candidate?.text, candidate?.sourceSession]
    .map((value) => clean(value, 1000))
    .join('\u0000');
  return createHash('sha256').update(input).digest('hex').slice(0, 16);
}

export function buildMemoryCandidates(sessionStates, reviewState = {}) {
  const reviewed = reviewState?.items || {};
  const candidates = [];
  const seen = new Set();

  for (const session of sessionStates || []) {
    for (const fact of session?.facts?.items || []) {
      const candidate = {
        type: clean(fact.type, 40) || 'context',
        text: clean(fact.text, 240),
        sourceSession: session.id,
        sourceName: session.name || session.id,
        sourceTime: fact.time || session.updatedAt || null
      };
      if (!candidate.text) continue;
      candidate.id = memoryCandidateId(candidate);
      if (seen.has(candidate.id)) continue;
      seen.add(candidate.id);
      candidate.status = reviewed[candidate.id]?.status || 'pending';
      candidate.reviewedAt = reviewed[candidate.id]?.reviewedAt || null;
      candidates.push(candidate);
    }
  }

  return candidates
    .sort((left, right) => String(right.sourceTime || '').localeCompare(String(left.sourceTime || '')))
    .slice(0, 30);
}

export function appendApprovedMemory(content, candidate) {
  const current = String(content || '').trimEnd();
  if (current.includes(`<!-- openmanager-memory:${candidate.id} -->`)) {
    return current + '\n';
  }

  const section = '## 已确认记忆';
  const marker = `<!-- openmanager-memory:${candidate.id} -->`;
  const line = `- **${candidate.type || 'context'}**：${candidate.text} ${marker}`;
  if (current.includes(section)) {
    return `${current}\n${line}\n`;
  }
  return `${current}\n\n${section}\n\n${line}\n`;
}
