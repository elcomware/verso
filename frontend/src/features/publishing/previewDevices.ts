// Shared presentation choices; never change the authored document/export size.
export const previewDeviceKeys = ['desktop','laptop','tablet','mobile'] as const
export type PreviewDevice = typeof previewDeviceKeys[number]

// Web article previews are actual responsive page widths. Social previews use
// card-specific CSS widths for these same four device choices.
export const webPreviewWidths: Readonly<Record<PreviewDevice,number>> = {
  desktop:1200, laptop:1024, tablet:768, mobile:390,
}
