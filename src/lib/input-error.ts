// A mistake the person can fix (shown next to the form). Anything else thrown by a service
// is a bug and should fail loudly. Server actions turn this into { error: message }.
export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputError";
  }
}
