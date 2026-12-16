export interface RenderBackend<Context> {
  render(context: Context): void;
  dispose(): void;
}
