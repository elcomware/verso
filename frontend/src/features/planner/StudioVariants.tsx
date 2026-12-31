import type { RefObject } from 'react'
import { CaptionField } from '../publishing/CaptionField'
import { WritingCount } from '../publishing/PostCopy'
import type { Destination } from './releaseOptions'
import type { Piece } from './socialSchedule'

export type Preview = { url: string; width: number; height: number; bytes: number }
export type Variant = { copy: string; styles?: Piece[]; alt?: string; when: string; image?: Preview }

type Props={
  customField:RefObject<HTMLTextAreaElement|null>
  fr:boolean; busy:boolean; series:boolean; plain:string; description:string; postingZone:string
  customTargets:Destination[]; shown?:Destination; view:(id:string)=>void
  savedCaption:(id:string)=>string|undefined; variantFor:(id:string)=>Variant|undefined
  updateVariant:(id:string,value:Variant|null)=>void
  chooseImage:(key:string,variant:Variant,file:File)=>Promise<void>
}

export function StudioVariants({fr,busy,variantFor,savedCaption,updateVariant,customTargets,plain,
  view,shown,series,postingZone,description,chooseImage,customField}:Props){
  return <>
    {customTargets.some((c) => variantFor(c.id)) && (
      <p className="ep-note">
        {fr
          ? 'Les publications personnalisées utilisent leur propre légende ci-dessous.'
          : 'Custom posts use their own captions below.'}
      </p>
    )}
    {customTargets.length > 0 && (
      <fieldset className="ep-variants" disabled={busy}>
        <legend>{fr?'Personnaliser par destination':'Customise by destination'}</legend>
        {customTargets.map((channel) => {
          const key = channel.id
          const variant = variantFor(key)
          return (
            <div key={key} onFocus={() => view(key)} data-preview={shown?.id === key}>
              <label>
                <input
                  type="checkbox"
                  checked={!!variant}
                  onChange={(e) =>
                    updateVariant(
                      key,
                      e.target.checked
                        ? { copy: savedCaption(key) ?? plain, when: '' }
                        : null,
                    )
                  }
                />{' '}
                {fr?'Publication personnalisée pour':'Custom post for'} {channel.name}
              </label>
              <WritingCount
                text={variant?.copy ?? plain}
                channel={channel.network || key}
                fr={fr}
              />
              {variant && (
                <div className="ep-variant">
                  {savedCaption(key) !== undefined && (
                    <small>
                      {fr
                        ? 'Version du projet. Les modifications ici concernent cet envoi uniquement.'
                        : 'Project version. Changes here apply to this delivery only.'}
                    </small>
                  )}
                  <CaptionField field={shown?.id===key?customField:undefined} custom queued
                    label={(fr?'Légende pour ':'Caption for ')+channel.name} rows={4} disabled={busy} fr={fr}
                    text={variant.copy} styles={variant.styles} network={channel.network||key}
                    change={draft=>updateVariant(key,{...variant,copy:draft.text,styles:draft.styles})}/>
                  <label>
                    {fr?'Image pour':'Image for'} {channel.name}
                    <input
                      type="file"
                      accept="image/jpeg,image/png"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) void chooseImage(key, variant, file)
                        e.target.value = ''
                      }}
                    />
                  </label>
                  {variant.image ? (
                    <div>
                      <button data-access="action.planner.use_original_image"
                        type="button"
                        onClick={() =>
                          updateVariant(key, {
                            ...variant,
                            image: undefined,
                            alt: undefined,
                          })
                        }
                      >
                        {fr?'Utiliser l’image d’origine':'Use original image'}
                      </button>
                    </div>
                  ) : (
                    <small>{fr?'Page actuelle':'Uses the current page'}</small>
                  )}
                  <label>
                    {fr?'Texte alternatif pour':'Alt text for'} {channel.name}
                    <textarea
                      rows={2}
                      value={variant.alt ?? description}
                      onChange={(e) => updateVariant(key, { ...variant, alt: e.target.value })}
                    />
                  </label>
                  {!series && (
                    <>
                      <label>
                        {fr?'Heure pour':'Time for'} {channel.name} · {postingZone}
                        <input
                          type="datetime-local"
                          value={variant.when}
                          onChange={(e) =>
                            updateVariant(key, { ...variant, when: e.target.value })
                          }
                        />
                      </label>
                      <small>{fr?'Laissez vide pour utiliser l’heure partagée.':'Leave blank to follow the shared delivery time.'}</small>
                    </>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </fieldset>
    )}
  </>
}
