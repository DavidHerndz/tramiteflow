import makeWASocket, {
    useMultiFileAuthState,
    DisconnectReason
} from '@whiskeysockets/baileys';

import qrcode from 'qrcode-terminal';
import pino from 'pino';
import { mkdir } from 'node:fs/promises';

const logger = pino({ level: 'silent' });

let reconnectTimer;
let attempts = 0;

async function conectarWhatsApp() {

    await mkdir('./auth_session', {
        recursive: true,
        mode: 0o700
    });

    const { state, saveCreds } =
        await useMultiFileAuthState('./auth_session');

    const sock = makeWASocket({
        auth: state,
        logger,
        syncFullHistory: false,
        markOnlineOnConnect: false,
        browser: ['TramiteFlow', 'Chrome', '1.0.0']
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {

        const {
            connection,
            lastDisconnect,
            qr
        } = update;

        if (qr) {
            console.log('\n================================');
            console.log(' TRAMITEFLOW - VINCULAR WHATSAPP');
            console.log('================================\n');

            qrcode.generate(qr, { small: true });

            console.log('\nEscanea el QR desde WhatsApp.');
        }

        if (connection === 'open') {

            attempts = 0;

            console.log('\n[OK] WhatsApp conectado.');
            console.log('[OK] Sesion vinculada.');

            try {

                const grupos =
                    await sock.groupFetchAllParticipating();

                const lista = Object.values(grupos);

                console.log(
                    `\nGrupos encontrados: ${lista.length}\n`
                );

                lista.forEach((grupo, index) => {
                    console.log(
                        `${index + 1}. ${grupo.subject}`
                    );
                });

                console.log('\nEsperando mensajes nuevos...');

            } catch (error) {
                console.error(
                    'Error consultando grupos:',
                    error.message
                );
            }
        }

        if (connection === 'close') {

            const codigo =
                lastDisconnect?.error?.output?.statusCode;

            console.log(
                '\nConexion cerrada. Codigo:', codigo
            );

            if (codigo === DisconnectReason.loggedOut) {
                console.log(
                    'Sesion cerrada. Se requiere nueva vinculacion.'
                );
                return;
            }

            if (attempts >= 5) {
                console.log(
                    'Limite de reconexiones alcanzado.'
                );
                return;
            }

            attempts++;

            clearTimeout(reconnectTimer);

            reconnectTimer = setTimeout(() => {
                conectarWhatsApp().catch(console.error);
            }, 5000);
        }
    });

    sock.ev.on('messages.upsert', ({ messages, type }) => {

        if (type !== 'notify') return;

        for (const msg of messages) {

            if (!msg.message) continue;
            if (msg.key.fromMe) continue;

            const grupoId = msg.key.remoteJid;

            if (!grupoId?.endsWith('@g.us')) continue;

            const texto =
                msg.message.conversation ||
                msg.message.extendedTextMessage?.text ||
                '';

            if (!texto.trim()) continue;

            console.log('\n================================');
            console.log(' NUEVO MENSAJE DE GRUPO');
            console.log('================================');
            console.log('Grupo ID:', grupoId);
            console.log('Mensaje ID:', msg.key.id);
            console.log('Remitente:', msg.pushName || 'Desconocido');
            console.log('Fecha:', new Date().toLocaleString('es-MX'));
            console.log('Mensaje:', texto);
            console.log('================================\n');
        }
    });
}

console.log('Iniciando TrámiteFlow v0.1.0...');

conectarWhatsApp().catch(console.error);
