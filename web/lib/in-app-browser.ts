/**
 * True inside the browsers built into social apps, where Google refuses to sign people in
 * (error "disallowed_useragent"). "; wv)" marks any Android WebView.
 */
export function isInAppBrowser(userAgent: string) {
  return /FBAN|FBAV|Instagram|BytedanceWebview|musical_ly|Snapchat|Pinterest|LinkedInApp|Twitter for|\bLine\/|; wv\)/.test(userAgent);
}
