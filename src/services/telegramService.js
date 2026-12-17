const { userModel, dosenModel, kelasModel, ruangLabModel, tipePraktikumModel } = require('../models')

const TELEGRAM_TIMEOUT_MS = 8000
const TELEGRAM_MAX_ATTEMPTS = 3
const TELEGRAM_RETRY_DELAY_MS = 500

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// TELEGRAM_CHAT_ID bisa berisi satu ID atau beberapa ID dipisahkan koma.
const getTelegramChatIds = () => {
    const raw = process.env.TELEGRAM_CHAT_ID ?? ''
    return raw.split(',').map((id) => id.trim()).filter(Boolean)
}

const sendToChatId = async (token, chatId, message) => {
    for (let attempt = 1; attempt <= TELEGRAM_MAX_ATTEMPTS; attempt++) {
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), TELEGRAM_TIMEOUT_MS)
        try {
            const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: chatId,
                    text: message,
                    disable_web_page_preview: true
                }),
                signal: controller.signal
            })
            if (response.ok) return true

            const detail = await response.text().catch(() => '')
            const retryable = response.status === 429 || response.status >= 500
            console.error(`[telegram] Gagal mengirim notifikasi ke ${chatId} (percobaan ${attempt}/${TELEGRAM_MAX_ATTEMPTS}): HTTP ${response.status} ${detail}`)
            if (!retryable) return false
        } catch (error) {
            const reason = error.cause?.code ?? error.message
            console.error(`[telegram] Gagal mengirim notifikasi ke ${chatId} (percobaan ${attempt}/${TELEGRAM_MAX_ATTEMPTS}): ${reason}`)
        } finally {
            clearTimeout(timer)
        }

        if (attempt < TELEGRAM_MAX_ATTEMPTS) {
            await sleep(TELEGRAM_RETRY_DELAY_MS * attempt)
        }
    }
    return false
}

const sendTelegramMessage = async (message) => {
    const token = process.env.TELEGRAM_BOT_TOKEN
    const chatIds = getTelegramChatIds()
    if (!token || chatIds.length === 0) {
        console.warn('[telegram] TELEGRAM_BOT_TOKEN atau TELEGRAM_CHAT_ID belum diset; notifikasi dilewati')
        return false
    }

    const results = await Promise.all(
        chatIds.map((chatId) => sendToChatId(token, chatId, message))
    )
    return results.every(Boolean)
}

// Notifikasi laporan praktikum baru. Semua kegagalan (DB, jaringan, Telegram)
// ditangkap di sini agar tidak pernah mengganggu alur pelaporan.
const notifyPraktikumAdded = async (history) => {
    try {
        const [user, dosen, kelas, lab, tipe] = await Promise.all([
            userModel.findByPk(history.idUser, { attributes: ['nama'] }),
            dosenModel.findByPk(history.idDosen, { attributes: ['namaDosen'] }),
            kelasModel.findByPk(history.idKelas, { attributes: ['namaKelas'] }),
            ruangLabModel.findByPk(history.idLab, { attributes: ['ruanganLab'] }),
            tipePraktikumModel.findByPk(history.idPraktikum, { attributes: ['namaPraktikum'] })
        ])

        const lines = [
            '📋 Laporan Praktikum Baru',
            `Asisten: ${user?.nama ?? history.idUser}`,
            `Praktikum: ${tipe?.namaPraktikum ?? history.idPraktikum}`,
            `Lab: ${lab?.ruanganLab ?? history.idLab}`,
            `Dosen: ${dosen?.namaDosen ?? history.idDosen}`,
            `Kelas: ${kelas?.namaKelas ?? history.idKelas}`,
            `Pertemuan: ${history.pertemuan}`,
            `Tanggal: ${history.tanggal ?? '-'}`,
            `Waktu: ${history.waktu ?? '-'}`
        ]
        await sendTelegramMessage(lines.join('\n'))
    } catch (error) {
        console.error(`[telegram] Gagal menyiapkan notifikasi laporan praktikum: ${error.message}`)
    }
}

module.exports = { sendTelegramMessage, notifyPraktikumAdded }
