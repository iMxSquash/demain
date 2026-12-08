/** The answer of a refused scenario name. React resets the form after an action, so the typed name comes back. */
export interface ScenarioNameState {
  /** Set when the refusal is about the name; otherwise the notice is a toast. */
  field?: "name";
  message: string;
  name: string;
}

/** The scenario page, built by #246. */
export const scenarioPath = (id: number) => `/simulations/${id}`;
export const validatePath = (id: number) => `${scenarioPath(id)}/validate`;
