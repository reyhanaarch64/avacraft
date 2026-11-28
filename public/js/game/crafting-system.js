export class CraftingSystem {
  constructor(recipes, player) {
    this.recipes = recipes;
    this.player = player;
  }

  canCraft(recipe, hasStation) {
    if (recipe.station && !hasStation(recipe.station)) return false;
    if (this.player.mode === "creative") return true;
    return recipe.ingredients.every((ingredient) =>
      this.player.hasResource(ingredient.type, ingredient.id, ingredient.count)) &&
      this.player.canAddResource(recipe.output.type, recipe.output.id, recipe.output.count);
  }

  craft(recipeId, hasStation) {
    const recipe = this.recipes.find((candidate) => candidate.id === recipeId);
    if (!recipe || !this.canCraft(recipe, hasStation)) return false;
    if (this.player.mode !== "creative") {
      for (const ingredient of recipe.ingredients) {
        this.player.removeResource(ingredient.type, ingredient.id, ingredient.count);
      }
    }
    return this.player.addResource(recipe.output.type, recipe.output.id, recipe.output.count);
  }
}
