export type {
  LangGraphAgentParams,
  ReActLoopResult,
  ReActToolOutcome,
  ReActTurnResponse,
} from './langgraph-agent.ts';
import { runLangGraphAgentPipeline, type LangGraphAgentParams, type ReActLoopResult } from './langgraph-agent.ts';

/**
 * Bounded Plan-Execute-Observe-Verify LangGraph agent kernel decoupled from transport.
 * Runs on `@langchain/langgraph/web` StateGraph with hybrid RAG, Reflexion, stagnation guard, and HITL.
 */
export async function runBoundedReActLoop(params: LangGraphAgentParams): Promise<ReActLoopResult> {
  return runLangGraphAgentPipeline(params);
}
