<?php
declare(strict_types=1);

namespace CampusConnect\Services;

use Throwable;

class MailService
{
    /**
     * Send an HTML email using SMTP (if configured in .env) or native PHP mail() on cPanel.
     */
    public static function sendHtml(string $toEmail, string $subject, string $htmlBody, string $plainFallback = ''): array
    {
        $envLoader = __DIR__ . '/../../config/env.php';
        if (is_file($envLoader)) {
            ($load = require $envLoader)();
        }

        $toEmail = trim($toEmail);
        if ($toEmail === '' || !filter_var($toEmail, FILTER_VALIDATE_EMAIL)) {
            return ['sent' => false, 'error' => 'Invalid recipient email address'];
        }

        $fromEmail = trim((string)(getenv('MAIL_FROM') ?: 'no-reply@campusconnect.skysoftsystems.co.ke'));
        $fromName = trim((string)(getenv('MAIL_FROM_NAME') ?: 'CampusConnect Portal'));

        $smtpHost = trim((string)(getenv('SMTP_HOST') ?: ''));
        $smtpPort = (int)(getenv('SMTP_PORT') ?: 465);
        $smtpUser = trim((string)(getenv('SMTP_USER') ?: ''));
        $smtpPass = (string)(getenv('SMTP_PASS') ?: '');

        // Try direct SMTP if explicitly configured in backend/.env
        if ($smtpHost !== '' && $smtpUser !== '' && $smtpPass !== '') {
            $smtpResult = self::sendViaSmtp($smtpHost, $smtpPort, $smtpUser, $smtpPass, $fromEmail, $fromName, $toEmail, $subject, $htmlBody);
            if ($smtpResult['sent']) {
                return $smtpResult;
            }
        }

        // Default: cPanel / Linux native sendmail via PHP mail()
        $boundary = 'cc_' . bin2hex(random_bytes(8));
        $plain = $plainFallback !== '' ? $plainFallback : trim(strip_tags(str_replace(['<br>', '<br/>', '<br />', '</p>', '</div>'], "\n", $htmlBody)));

        $headers = [
            "MIME-Version: 1.0",
            "From: {$fromName} <{$fromEmail}>",
            "Reply-To: {$fromEmail}",
            "Content-Type: multipart/alternative; boundary=\"{$boundary}\""
        ];

        $message = "--{$boundary}\r\n"
            . "Content-Type: text/plain; charset=UTF-8\r\n"
            . "Content-Transfer-Encoding: 8bit\r\n\r\n"
            . $plain . "\r\n\r\n"
            . "--{$boundary}\r\n"
            . "Content-Type: text/html; charset=UTF-8\r\n"
            . "Content-Transfer-Encoding: 8bit\r\n\r\n"
            . $htmlBody . "\r\n\r\n"
            . "--{$boundary}--\r\n";

        $extraParams = "-f{$fromEmail}";
        $ok = @mail($toEmail, $subject, $message, implode("\r\n", $headers), $extraParams);
        if (!$ok) {
            $ok = @mail($toEmail, $subject, $message, implode("\r\n", $headers));
        }

        return [
            'sent' => (bool)$ok,
            'error' => $ok ? null : 'Server mail() returned false'
        ];
    }

    /**
     * Dispatch a formatted Welcome & Login Credentials email when a Staff or Student account is created.
     */
    public static function sendWelcomeEmail(array $account, string $rawPassword): array
    {
        $portalUrl = rtrim((string)(getenv('APP_URL') ?: 'https://campusconnect.skysoftsystems.co.ke'), '/');
        $firstName = htmlspecialchars((string)($account['first_name'] ?? 'Member'), ENT_QUOTES, 'UTF-8');
        $lastName = htmlspecialchars((string)($account['last_name'] ?? ''), ENT_QUOTES, 'UTF-8');
        $fullName = trim("{$firstName} {$lastName}");
        $email = (string)($account['email'] ?? '');
        $idLabel = strtoupper((string)($account['user_role'] ?? $account['role'] ?? '')) === 'STUDENT'
            ? 'Admission / Reg Number'
            : 'Payroll / Staff ID';
        $payrollNo = htmlspecialchars((string)($account['payroll_number'] ?? ''), ENT_QUOTES, 'UTF-8');
        $roleLabel = strtoupper((string)($account['user_role'] ?? $account['role'] ?? 'MEMBER'));
        $deptName = htmlspecialchars((string)($account['department_name'] ?? 'CampusConnect'), ENT_QUOTES, 'UTF-8');
        $safePass = htmlspecialchars($rawPassword, ENT_QUOTES, 'UTF-8');

        $subject = "Welcome to CampusConnect — Your Account Login Details";

        $html = <<<HTML
<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <div style="max-width:560px;margin:24px auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
    <div style="background:linear-gradient(135deg,#1d4ed8,#4338ca);padding:24px;color:#ffffff;">
      <h1 style="margin:0;font-size:20px;font-weight:700;">CampusConnect</h1>
      <p style="margin:4px 0 0;font-size:13px;opacity:0.9;">Academic Staff, Tutors &amp; Student Communication Portal</p>
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.6;">
      <p style="margin-top:0;">Hello <strong>{$fullName}</strong>,</p>
      <p>Your CampusConnect account has been created under <strong>{$deptName}</strong> (Role: <strong>{$roleLabel}</strong>).</p>
      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:16px;margin:18px 0;font-family:monospace;font-size:13px;">
        <div style="margin-bottom:6px;"><strong>Portal URL:</strong> <a href="{$portalUrl}" style="color:#4338ca;">{$portalUrl}</a></div>
        <div style="margin-bottom:6px;"><strong>{$idLabel}:</strong> {$payrollNo}</div>
        <div style="margin-bottom:6px;"><strong>Email:</strong> {$email}</div>
        <div><strong>Temporary Password:</strong> {$safePass}</div>
      </div>
      <p style="margin:18px 0;">
        <a href="{$portalUrl}" style="display:inline-block;background:#4338ca;color:#ffffff;text-decoration:none;font-weight:700;padding:10px 20px;border-radius:8px;font-size:13px;">
          Sign In to CampusConnect
        </a>
      </p>
      <p style="font-size:12px;color:#64748b;margin-bottom:0;">
        For your security, please sign in and update your password under <strong>Settings &rarr; Change Password</strong>.
      </p>
    </div>
  </div>
</body>
</html>
HTML;

        $plain = "Hello {$fullName},\n\n"
            . "Your CampusConnect account has been created under {$deptName} (Role: {$roleLabel}).\n\n"
            . "Portal URL: {$portalUrl}\n"
            . "{$idLabel}: {$payrollNo}\n"
            . "Email: {$email}\n"
            . "Temporary Password: {$rawPassword}\n\n"
            . "Please sign in and change your password under Settings -> Change Password.\n";

        return self::sendHtml($email, $subject, $html, $plain);
    }

    /**
     * Minimal zero-dependency SMTP client (supports SSL 465 & STARTTLS 587)
     */
    private static function sendViaSmtp(
        string $host,
        int $port,
        string $user,
        string $pass,
        string $fromEmail,
        string $fromName,
        string $toEmail,
        string $subject,
        string $htmlBody
    ): array {
        try {
            $remote = ($port === 465 ? "ssl://{$host}:{$port}" : "tcp://{$host}:{$port}");
            $ctx = stream_context_create(['ssl' => ['verify_peer' => false, 'verify_peer_name' => false]]);
            $fp = @stream_socket_client($remote, $errno, $errstr, 15, STREAM_CLIENT_CONNECT, $ctx);
            if (!$fp) {
                return ['sent' => false, 'error' => "SMTP connect failed: {$errstr}"];
            }
            stream_set_timeout($fp, 15);

            $read = function () use ($fp): string {
                $data = '';
                while (($line = fgets($fp, 515)) !== false) {
                    $data .= $line;
                    if (strlen($line) >= 4 && $line[3] === ' ') break;
                }
                return $data;
            };
            $cmd = function (string $c) use ($fp, $read): string {
                fwrite($fp, $c . "\r\n");
                return $read();
            };

            $read(); // greeting
            $cmd("EHLO campusconnect.local");
            if ($port === 587) {
                $cmd("STARTTLS");
                stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT);
                $cmd("EHLO campusconnect.local");
            }
            $cmd("AUTH LOGIN");
            $cmd(base64_encode($user));
            $authResp = $cmd(base64_encode($pass));
            if (strpos($authResp, '235') !== 0) {
                fclose($fp);
                return ['sent' => false, 'error' => 'SMTP auth failed'];
            }
            $cmd("MAIL FROM:<{$fromEmail}>");
            $cmd("RCPT TO:<{$toEmail}>");
            $cmd("DATA");

            $msgId = '<' . bin2hex(random_bytes(12)) . '@campusconnect.skysoftsystems.co.ke>';
            $dateHeader = date('r');
            $rawMsg = "Date: {$dateHeader}\r\n"
                . "Message-ID: {$msgId}\r\n"
                . "From: {$fromName} <{$fromEmail}>\r\n"
                . "Reply-To: {$fromEmail}\r\n"
                . "To: <{$toEmail}>\r\n"
                . "Subject: {$subject}\r\n"
                . "MIME-Version: 1.0\r\n"
                . "Content-Type: text/html; charset=UTF-8\r\n\r\n"
                . $htmlBody . "\r\n.";
            $dataResp = $cmd($rawMsg);
            $cmd("QUIT");
            fclose($fp);

            return [
                'sent' => strpos($dataResp, '250') === 0,
                'error' => strpos($dataResp, '250') === 0 ? null : trim($dataResp)
            ];
        } catch (Throwable $e) {
            return ['sent' => false, 'error' => $e->getMessage()];
        }
    }
}
