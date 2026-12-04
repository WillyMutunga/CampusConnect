<?php
declare(strict_types=1);

namespace CampusConnect\Services;

use CampusConnect\Database;
use Throwable;

/**
 * Pure PHP 8.2+ Web Push Service implementing:
 * - RFC 8291 (Message Encryption for Web Push - aes128gcm)
 * - RFC 8292 (VAPID - ES256 JWT Authentication)
 * Zero external Composer dependencies.
 */
class WebPushService
{
    private const P256_SPKI_PREFIX_HEX = '3059301306072a8648ce3d020106082a8648ce3d030107034200';
    private static bool $tablesReady = false;

    public static function ensureTables(): void
    {
        if (self::$tablesReady) {
            return;
        }
        $pdo = Database::getConnection();
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS push_subscriptions (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                staff_id UUID NOT NULL REFERENCES staff_profiles(id) ON DELETE CASCADE,
                endpoint TEXT NOT NULL UNIQUE,
                p256dh VARCHAR(255) NOT NULL,
                auth VARCHAR(255) NOT NULL,
                user_agent VARCHAR(255),
                created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        ");
        $pdo->exec("CREATE INDEX IF NOT EXISTS idx_push_subscriptions_staff ON push_subscriptions (staff_id)");
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS app_settings (
                setting_key VARCHAR(100) PRIMARY KEY,
                setting_value TEXT NOT NULL,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        ");
        self::$tablesReady = true;
    }

    private static function base64UrlEncode(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    private static function base64UrlDecode(string $data): string
    {
        $pad = strlen($data) % 4;
        if ($pad > 0) {
            $data .= str_repeat('=', 4 - $pad);
        }
        return (string)base64_decode(strtr($data, '-_', '+/'));
    }

    private static function createEcKeyPair(): array
    {
        $cfg = [
            'curve_name' => 'prime256v1',
            'private_key_type' => OPENSSL_KEYTYPE_EC,
        ];
        $key = @openssl_pkey_new($cfg);
        if (!$key) {
            $tmpCnf = sys_get_temp_dir() . '/campusconnect_openssl.cnf';
            if (!is_file($tmpCnf)) {
                @file_put_contents($tmpCnf, "[req]\ndefault_bits = 2048\ndistinguished_name = dn\n[dn]\n");
            }
            $cfg['config'] = $tmpCnf;
            $key = openssl_pkey_new($cfg);
        }

        if (!$key) {
            throw new \RuntimeException('Unable to generate EC P-256 keypair via OpenSSL.');
        }

        $details = openssl_pkey_get_details($key);
        $pubRaw = "\x04"
            . str_pad($details['ec']['x'], 32, "\x00", STR_PAD_LEFT)
            . str_pad($details['ec']['y'], 32, "\x00", STR_PAD_LEFT);

        $privPem = '';
        openssl_pkey_export($key, $privPem, null, $cfg);

        return [
            'key' => $key,
            'public_raw' => $pubRaw,
            'public_b64' => self::base64UrlEncode($pubRaw),
            'private_pem' => $privPem,
        ];
    }

    /**
     * Load or auto-generate persistent VAPID keys in PostgreSQL app_settings
     */
    public static function getVapidKeys(): array
    {
        self::ensureTables();

        $pubRow = Database::fetchOne("SELECT setting_value FROM app_settings WHERE setting_key = 'vapid_public_key'");
        $privRow = Database::fetchOne("SELECT setting_value FROM app_settings WHERE setting_key = 'vapid_private_pem'");

        if ($pubRow && $privRow && !empty($pubRow['setting_value']) && !empty($privRow['setting_value'])) {
            return [
                'public_key' => $pubRow['setting_value'],
                'private_pem' => $privRow['setting_value'],
            ];
        }

        $pair = self::createEcKeyPair();

        Database::execute("
            INSERT INTO app_settings (setting_key, setting_value, updated_at)
            VALUES ('vapid_public_key', :val, NOW())
            ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = NOW()
        ", ['val' => $pair['public_b64']]);

        Database::execute("
            INSERT INTO app_settings (setting_key, setting_value, updated_at)
            VALUES ('vapid_private_pem', :val, NOW())
            ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = NOW()
        ", ['val' => $pair['private_pem']]);

        return [
            'public_key' => $pair['public_b64'],
            'private_pem' => $pair['private_pem'],
        ];
    }

    /**
     * Convert ASN.1 DER ECDSA signature into raw 64-byte R || S (RFC 7518 ES256)
     */
    private static function derToRawEs256(string $der): string
    {
        $offset = 0;
        if (ord($der[$offset++]) !== 0x30) {
            throw new \RuntimeException('Invalid DER signature sequence');
        }
        $seqLen = ord($der[$offset++]);
        if ($seqLen & 0x80) {
            $offset += ($seqLen & 0x7F);
        }

        if (ord($der[$offset++]) !== 0x02) {
            throw new \RuntimeException('Invalid DER R integer');
        }
        $rLen = ord($der[$offset++]);
        $r = substr($der, $offset, $rLen);
        $offset += $rLen;

        if (ord($der[$offset++]) !== 0x02) {
            throw new \RuntimeException('Invalid DER S integer');
        }
        $sLen = ord($der[$offset++]);
        $s = substr($der, $offset, $sLen);

        $r = ltrim($r, "\x00");
        $s = ltrim($s, "\x00");

        return str_pad($r, 32, "\x00", STR_PAD_LEFT) . str_pad($s, 32, "\x00", STR_PAD_LEFT);
    }

    /**
     * Build RFC 8292 VAPID Authorization header for a push endpoint
     */
    private static function buildVapidHeader(string $endpoint, array $vapid): string
    {
        $parts = parse_url($endpoint);
        $aud = ($parts['scheme'] ?? 'https') . '://' . ($parts['host'] ?? '');
        if (!empty($parts['port'])) {
            $aud .= ':' . $parts['port'];
        }

        $header = self::base64UrlEncode((string)json_encode(['typ' => 'JWT', 'alg' => 'ES256']));
        $claims = self::base64UrlEncode((string)json_encode([
            'aud' => $aud,
            'exp' => time() + 43200,
            'sub' => 'mailto:admin@campusconnect.skysoftsystems.co.ke',
        ], JSON_UNESCAPED_SLASHES));

        $signingInput = "{$header}.{$claims}";
        $privKey = openssl_pkey_get_private($vapid['private_pem']);
        if (!$privKey) {
            throw new \RuntimeException('Failed to load VAPID private key');
        }

        $derSig = '';
        if (!openssl_sign($signingInput, $derSig, $privKey, OPENSSL_ALGO_SHA256)) {
            throw new \RuntimeException('Failed to sign VAPID JWT');
        }

        $rawSig = self::derToRawEs256($derSig);
        $jwt = $signingInput . '.' . self::base64UrlEncode($rawSig);

        return "vapid t={$jwt}, k={$vapid['public_key']}";
    }

    /**
     * Encrypt payload according to RFC 8291 (aes128gcm)
     */
    private static function encryptPayload(string $plaintext, string $p256dhB64, string $authB64): string
    {
        $uaPublic = self::base64UrlDecode($p256dhB64);
        $authSecret = self::base64UrlDecode($authB64);

        if (strlen($uaPublic) !== 65 || strlen($authSecret) !== 16) {
            throw new \RuntimeException('Invalid push subscription key lengths');
        }

        // Convert client uncompressed P-256 public key to PEM SubjectPublicKeyInfo
        $spkiDer = hex2bin(self::P256_SPKI_PREFIX_HEX) . $uaPublic;
        $uaPubPem = "-----BEGIN PUBLIC KEY-----\n"
            . chunk_split(base64_encode($spkiDer), 64, "\n")
            . "-----END PUBLIC KEY-----\n";

        $localPair = self::createEcKeyPair();
        $asPublic = $localPair['public_raw'];

        $ecdhSecret = openssl_pkey_derive($uaPubPem, $localPair['key'], 32);
        if ($ecdhSecret === false) {
            throw new \RuntimeException('ECDH shared secret derivation failed');
        }
        $ecdhSecret = str_pad($ecdhSecret, 32, "\x00", STR_PAD_LEFT);

        // RFC 8291 Section 3.3 Key Derivation
        $prkKey = hash_hmac('sha256', $ecdhSecret, $authSecret, true);
        $keyInfo = "WebPush: info\x00" . $uaPublic . $asPublic;
        $ikm = hash_hmac('sha256', $keyInfo . "\x01", $prkKey, true);

        $salt = random_bytes(16);
        $prk = hash_hmac('sha256', $ikm, $salt, true);
        $cek = substr(hash_hmac('sha256', "Content-Encoding: aes128gcm\x00\x01", $prk, true), 0, 16);
        $nonce = substr(hash_hmac('sha256', "Content-Encoding: nonce\x00\x01", $prk, true), 0, 12);

        $paddedPlaintext = $plaintext . "\x02"; // 0x02 final record delimiter
        $tag = '';
        $ciphertext = openssl_encrypt(
            $paddedPlaintext,
            'aes-128-gcm',
            $cek,
            OPENSSL_RAW_DATA,
            $nonce,
            $tag,
            '',
            16
        );

        if ($ciphertext === false || strlen($tag) !== 16) {
            throw new \RuntimeException('AES-128-GCM encryption failed');
        }

        // RFC 8188 Content Coding Header: salt(16) || rs(4) || idlen(1) || keyid(65)
        $header = $salt . pack('N', 4096) . chr(strlen($asPublic)) . $asPublic;
        return $header . $ciphertext . $tag;
    }

    /**
     * Dispatch a Web Push notification in parallel to a list of staff_ids
     */
    public static function sendToStaffIds(array $staffIds, array $payload): array
    {
        if (empty($staffIds)) {
            return ['sent' => 0, 'failed' => 0];
        }

        try {
            self::ensureTables();

            $staffIds = array_values(array_unique(array_filter($staffIds)));
            if (empty($staffIds)) {
                return ['sent' => 0, 'failed' => 0];
            }

            $placeholders = implode(',', array_fill(0, count($staffIds), '?'));
            $subs = Database::fetchAll("
                SELECT id, staff_id, endpoint, p256dh, auth
                FROM push_subscriptions
                WHERE staff_id IN ({$placeholders})
            ", $staffIds);

            if (empty($subs)) {
                return ['sent' => 0, 'failed' => 0];
            }

            $vapid = self::getVapidKeys();
            $jsonPayload = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

            $mh = curl_multi_init();
            $handles = [];

            foreach ($subs as $sub) {
                try {
                    $encrypted = self::encryptPayload($jsonPayload, $sub['p256dh'], $sub['auth']);
                    $authHeader = self::buildVapidHeader($sub['endpoint'], $vapid);

                    $ch = curl_init($sub['endpoint']);
                    curl_setopt_array($ch, [
                        CURLOPT_POST => true,
                        CURLOPT_POSTFIELDS => $encrypted,
                        CURLOPT_RETURNTRANSFER => true,
                        CURLOPT_CONNECTTIMEOUT => 3,
                        CURLOPT_TIMEOUT => 5,
                        CURLOPT_HTTPHEADER => [
                            'Content-Type: application/octet-stream',
                            'Content-Encoding: aes128gcm',
                            'TTL: 86400',
                            'Urgency: ' . (($payload['urgent'] ?? false) ? 'high' : 'normal'),
                            'Authorization: ' . $authHeader,
                            'Content-Length: ' . strlen($encrypted),
                        ],
                    ]);
                    curl_multi_add_handle($mh, $ch);
                    $handles[] = ['ch' => $ch, 'sub' => $sub];
                } catch (Throwable $e) {
                    // Skip malformed subscription silently
                }
            }

            $running = null;
            do {
                curl_multi_exec($mh, $running);
                if ($running) {
                    curl_multi_select($mh, 0.2);
                }
            } while ($running > 0);

            $sent = 0;
            $failed = 0;
            foreach ($handles as $item) {
                $ch = $item['ch'];
                $sub = $item['sub'];
                $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
                curl_multi_remove_handle($mh, $ch);
                curl_close($ch);

                if ($code >= 200 && $code < 300) {
                    $sent++;
                } else {
                    $failed++;
                    // Remove permanently expired / unsubscribed endpoints
                    if ($code === 404 || $code === 410) {
                        Database::execute("DELETE FROM push_subscriptions WHERE id = :id", ['id' => $sub['id']]);
                    }
                }
            }
            curl_multi_close($mh);

            return ['sent' => $sent, 'failed' => $failed];
        } catch (Throwable $e) {
            // Never let push delivery error break message posting
            return ['sent' => 0, 'failed' => 0, 'error' => $e->getMessage()];
        }
    }
}
