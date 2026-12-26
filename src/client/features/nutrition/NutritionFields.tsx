import { useTranslation } from 'react-i18next'

import { MACROS } from '../../../shared/meals'

import type { Goals } from '../../../shared/model'

type NutritionFieldsProps = { values?: Goals; draft?: FormData; isOptional?: boolean }

export const NutritionFields = ({ values, draft, isOptional = false }: NutritionFieldsProps) => {
  const { t, i18n } = useTranslation()
  return (
    <>
      <label>
        {t('log.calories')}
        <input
          required={!isOptional}
          name="calories"
          defaultValue={draft?.get('calories')?.toString() ?? values?.calories ?? ''}
          inputMode="numeric"
          pattern="[0-9]{1,6}"
        />
      </label>
      <div className="grid grid-cols-3 gap-2 narrow:grid-cols-1 narrow:[&_input]:w-[42%]">
        {MACROS.map(key => (
          <label
            className="flex min-w-0 flex-col justify-end narrow:flex-row narrow:items-center narrow:justify-between"
            key={key}
          >
            {t('day.' + key)} (g)
            <input
              required={!isOptional}
              name={key}
              inputMode="decimal"
              pattern="[0-9]{1,5}([.,][0-9]{1,2})?"
              defaultValue={
                draft?.get(key)?.toString() ??
                values?.[key]?.toLocaleString(i18n.language, { useGrouping: false }) ??
                ''
              }
            />
          </label>
        ))}
      </div>
    </>
  )
}
