import { findBestMove, SearchInput, SearchResult } from './chessAI';

self.onmessage = (event: MessageEvent<{ requestId: number; payload: SearchInput }>) => {
  const { requestId, payload } = event.data;
  const result: SearchResult = findBestMove(payload);
  self.postMessage({ requestId, result });
};
