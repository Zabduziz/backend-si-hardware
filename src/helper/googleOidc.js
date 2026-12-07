const crypto = require('crypto')
const jwt = require('jsonwebtoken')

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
const GOOGLE_JWKS_ENDPOINT = 'https://www.googleapis.com/oauth2/v3/certs'
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com']
const JWKS_DEFAULT_TTL_MS = 60 * 60 * 1000
const OAUTH_STATE_TYPE = 'google_oauth_state'

let cachedKeys = null
let cachedKeysExpiresAt = 0

const base64Url = (buffer) => buffer.toString('base64url')

const createPkcePair = () => {
    const codeVerifier = base64Url(crypto.randomBytes(32))
    const codeChallenge = base64Url(crypto.createHash('sha256').update(codeVerifier).digest())
    return { codeVerifier, codeChallenge }
}

const createOAuthState = (secret) => {
    const nonce = base64Url(crypto.randomBytes(16))
    const { codeVerifier, codeChallenge } = createPkcePair()
    const state = jwt.sign(
        { type: OAUTH_STATE_TYPE, nonce, codeVerifier },
        secret,
        { expiresIn: '10m' }
    )
    return { state, nonce, codeChallenge }
}

const verifyOAuthState = (state, secret) => {
    const decoded = jwt.verify(state, secret)
    if (decoded.type !== OAUTH_STATE_TYPE || typeof decoded.codeVerifier !== 'string' || typeof decoded.nonce !== 'string') {
        throw new Error('Invalid OAuth state payload')
    }
    return decoded
}

const buildAuthorizationUrl = ({ clientId, redirectUri, state, codeChallenge, nonce }) => {
    const url = new URL(GOOGLE_AUTH_ENDPOINT)
    url.searchParams.set('client_id', clientId)
    url.searchParams.set('redirect_uri', redirectUri)
    url.searchParams.set('response_type', 'code')
    url.searchParams.set('scope', 'openid email profile')
    url.searchParams.set('state', state)
    url.searchParams.set('nonce', nonce)
    url.searchParams.set('code_challenge', codeChallenge)
    url.searchParams.set('code_challenge_method', 'S256')
    url.searchParams.set('prompt', 'select_account')
    return url.toString()
}

const parseAllowedDomains = (value) => String(value || '')
    .split(',')
    .map((domain) => domain.trim().toLowerCase())
    .filter(Boolean)

const isAllowedDomain = (domain, allowedDomains) => {
    const candidate = String(domain || '').trim().toLowerCase()
    if (!candidate) return false
    return allowedDomains.some((base) => candidate === base || candidate.endsWith(`.${base}`))
}

const isAllowedEmail = (email, allowedDomains) => {
    const domain = String(email || '').split('@')[1]
    return isAllowedDomain(domain, allowedDomains)
}

const fetchJson = async (url, options = {}) => {
    const response = await fetch(url, { ...options, signal: AbortSignal.timeout(5000) })
    if (!response.ok) {
        const body = await response.text()
        throw new Error(`Request to ${url} failed with ${response.status}: ${body.slice(0, 200)}`)
    }
    return response
}

const loadGoogleKeys = async () => {
    const now = Date.now()
    if (cachedKeys && now < cachedKeysExpiresAt) return cachedKeys

    const response = await fetchJson(GOOGLE_JWKS_ENDPOINT)
    const body = await response.json()
    if (!Array.isArray(body.keys) || body.keys.length === 0) {
        throw new Error('Google JWKS response does not contain any keys')
    }

    const maxAge = /max-age=(\d+)/i.exec(response.headers.get('cache-control') || '')
    const ttl = maxAge ? Math.max(Number(maxAge[1]), 60) * 1000 : JWKS_DEFAULT_TTL_MS
    cachedKeys = body.keys
    cachedKeysExpiresAt = now + ttl
    return cachedKeys
}

const clearGoogleKeyCache = () => {
    cachedKeys = null
    cachedKeysExpiresAt = 0
}

const toPublicKey = (jwk) => crypto.createPublicKey({
    key: { kty: jwk.kty, n: jwk.n, e: jwk.e },
    format: 'jwk'
})

const verifyGoogleIdToken = async (idToken, { clientId }) => {
    const decoded = jwt.decode(idToken, { complete: true })
    if (!decoded || !decoded.header || !decoded.header.kid) {
        throw new Error('ID token is missing a key id')
    }

    let keys = await loadGoogleKeys()
    let jwk = keys.find((key) => key.kid === decoded.header.kid)
    if (!jwk) {
        clearGoogleKeyCache()
        keys = await loadGoogleKeys()
        jwk = keys.find((key) => key.kid === decoded.header.kid)
    }
    if (!jwk) throw new Error('ID token signing key not found')

    return jwt.verify(idToken, toPublicKey(jwk), {
        algorithms: ['RS256'],
        audience: clientId,
        issuer: GOOGLE_ISSUERS
    })
}

const exchangeCodeForTokens = async ({ code, clientId, clientSecret, redirectUri, codeVerifier }) => {
    const response = await fetchJson(GOOGLE_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            code,
            client_id: clientId,
            client_secret: clientSecret,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
            code_verifier: codeVerifier
        }).toString()
    })
    return response.json()
}

module.exports = {
    buildAuthorizationUrl,
    createOAuthState,
    verifyOAuthState,
    parseAllowedDomains,
    isAllowedDomain,
    isAllowedEmail,
    exchangeCodeForTokens,
    verifyGoogleIdToken,
    clearGoogleKeyCache
}
