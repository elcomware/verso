import { Check } from 'lucide-react'
import { useState } from 'react'
import { canPlaceFolder, folderLabel, type Folder } from './workspaceFolders'

const colours = [
  ['#328269', 'Green', 'Vert'],
  ['#4b84bd', 'Blue', 'Bleu'],
  ['#c6862b', 'Ochre', 'Ocre'],
  ['#be6254', 'Red', 'Rouge'],
  ['#9369b7', 'Violet', 'Violet'],
  ['#818d98', 'Slate', 'Ardoise'],
]
export function FolderEditor({
  fr,
  folders,
  edit,
  parent='',
  save,
  close,
  remove,
}: {
  fr: boolean
  folders: Folder[]
  edit?: Folder
  parent?:string
  save: (label: string, colour: string, parent:string) => void
  close: () => void
  remove: () => void
}) {
  const t = (en: string, french: string) => (fr ? french : en)
  const [name, setName] = useState(edit?.name ?? '')
  const [colour, paint] = useState(edit?.colour ?? colours[0][0])
  const [location,place]=useState(edit?.parent??parent)
  const label = name.trim().normalize()
  const duplicate = folders.some(
    (f) => f !== edit && f.name.trim().normalize().toLowerCase() === label.toLowerCase(),
  )
  const valid = !!label && canPlaceFolder(folders,edit?.id??'',location) && !duplicate && !/[\u0000-\u001f\u007f]/.test(label)
  return (
    <form
      className="ws-modal folder-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save(label, colour, location)
      }}
    >
      <label>
        {t('Folder name', 'Nom du dossier')}
        <input
          autoFocus
          required
          value={name}
          maxLength={50}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={duplicate}
        />
      </label>
      {duplicate && <p role="alert">{t('Folder already exists', 'Ce dossier existe déjà')}</p>}
      <label>
        {t('Location', 'Emplacement')}
        <select value={location} onChange={e=>place(e.target.value)}>
          <option value="">{t('My projects','Mes projets')}</option>
          {folders.filter(f=>canPlaceFolder(folders,edit?.id??'',f.id)).map(f=>
            <option key={f.id} value={f.id}>{folderLabel(folders,f.id)}</option>)}
        </select>
      </label>
      {!edit && (
        <>
          <fieldset>
            <legend>{t('Folder colour', 'Couleur du dossier')}</legend>
            {colours.map(([value, en, french]) => (
              <button
                type="button"
                key={value}
                aria-label={t(en, french)}
                aria-pressed={value === colour}
                style={{ backgroundColor: value }}
                onClick={() => paint(value)}
              >
                {value === colour && <Check size={16} />}
              </button>
            ))}
          </fieldset>
        </>
      )}
      <footer className="sx">
        {edit && (
          <button type="button" className="sb folder-remove" onClick={remove}>
            {t('Remove folder', 'Supprimer le dossier')}
          </button>
        )}
        <button type="button" className="sb" onClick={close}>
          {t('Cancel', 'Annuler')}
        </button>
        <button disabled={!valid} className="sb dark" data-access="tool.folders">
          {edit ? t('Save changes', 'Enregistrer') : t('Create folder', 'Créer le dossier')}
        </button>
      </footer>
    </form>
  )
}
