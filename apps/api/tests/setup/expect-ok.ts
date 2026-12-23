/** Unwraps a response that has to succeed for the test to make sense. */
export async function expectOk<T>(result: Promise<{ status: number; body: T }>): Promise<T> {
  const { status, body } = await result;
  if (status >= 300) throw new Error(`Setup failed with ${status}: ${JSON.stringify(body)}`);
  return body;
}
