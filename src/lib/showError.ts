/** Shows the server's reason when an action is refused. */
export async function showError(res: Response) {
  const body = await res.json().catch(() => null);
  window.alert(body?.error || 'The request failed. Please try again.');
}
