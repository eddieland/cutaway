declare module 'virtual:kit' {
  const urls: Record<import('./bake/recipes.ts').AssetName, string>
  export default urls
}
