// Only these fixed identifiers cross extension messaging boundaries. Never send
// exception messages, attachment URLs, cookies, or response bodies as diagnostics.
const stages={
  INVALID_REQUEST:'request',
  CROSS_ORIGIN:'routing',
  SOURCE_UNAVAILABLE:'routing',
  PERMISSION_REQUIRED:'permission',
  REDIRECT_NOT_PERMITTED:'permission',
  CANCELLED:'cancel',
  PAGE_FETCH_FAILED:'fetch',
  FETCH_FAILED:'fetch',
  AUTH_REQUIRED:'response',
  HTTP_ERROR:'response',
  INVALID_CONTENT:'validation',
  SIZE_LIMIT:'validation',
  TRANSFER_FAILED:'transfer',
  STORAGE_FAILED:'storage',
  CHANNEL_FAILED:'messaging',
} as const;
export type ContextCode=keyof typeof stages;
export type ContextFailure={code:ContextCode;stage:(typeof stages)[ContextCode]};
export type ContextReply={ok:true}|{ok:false;failure:ContextFailure};
export function contextFailure(code:ContextCode):ContextFailure{return {code,stage:stages[code]};}
export function contextError(code:ContextCode):ContextReply{return {ok:false,failure:contextFailure(code)};}
export function readContextFailure(value:unknown):ContextFailure{
  if(value&&typeof value==='object'){
    const code=(value as {code?:unknown}).code;
    if(typeof code==='string'&&Object.prototype.hasOwnProperty.call(stages,code))return contextFailure(code as ContextCode);
  }
  return contextFailure('CHANNEL_FAILED');
}
export class ContextRetrievalError extends Error{
  readonly failure:ContextFailure;
  constructor(code:ContextCode){super('Attachment retrieval failed.');this.failure=contextFailure(code);}
}
export function failureFromError(error:unknown,fallback:ContextCode):ContextFailure{
  if(error instanceof ContextRetrievalError)return error.failure;
  if(error instanceof DOMException&&error.name==='AbortError')return contextFailure('CANCELLED');
  if(error instanceof Error){
    if(error.message==='File size limit exceeded.')return contextFailure('SIZE_LIMIT');
    if(error.message==='Temporary storage is unavailable for this import.')return contextFailure('STORAGE_FAILED');
    if(error.message==='Sign in to the website before importing this attachment.')return contextFailure('AUTH_REQUIRED');
  }
  return contextFailure(fallback);
}
