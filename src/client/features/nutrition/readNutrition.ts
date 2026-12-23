export const readNutrition = (form: FormData) => {
  const value = (key: string) => Number(String(form.get(key)).replace(',', '.'))
  return {
    calories: value('calories'),
    protein: value('protein'),
    carbs: value('carbs'),
    fat: value('fat'),
  }
}
