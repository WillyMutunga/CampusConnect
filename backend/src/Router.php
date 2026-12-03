<?php
declare(strict_types=1);

namespace CampusConnect;

use Exception;
use Throwable;

class Router
{
    private array $routes = [];

    public function get(string $path, callable|array $handler, bool $requiresAuth = true): self
    {
        return $this->addRoute('GET', $path, $handler, $requiresAuth);
    }

    public function post(string $path, callable|array $handler, bool $requiresAuth = true): self
    {
        return $this->addRoute('POST', $path, $handler, $requiresAuth);
    }

    public function put(string $path, callable|array $handler, bool $requiresAuth = true): self
    {
        return $this->addRoute('PUT', $path, $handler, $requiresAuth);
    }

    public function delete(string $path, callable|array $handler, bool $requiresAuth = true): self
    {
        return $this->addRoute('DELETE', $path, $handler, $requiresAuth);
    }

    private function addRoute(string $method, string $path, callable|array $handler, bool $requiresAuth): self
    {
        // Convert route placeholders like {id} to regex named patterns
        $pattern = preg_replace('/\{([a-zA-Z0-9_]+)\}/', '(?P<$1>[^/]+)', $path);
        $pattern = '#^' . $pattern . '$#';

        $this->routes[] = [
            'method' => $method,
            'path' => $path,
            'pattern' => $pattern,
            'handler' => $handler,
            'requiresAuth' => $requiresAuth
        ];

        return $this;
    }

    public static function handleCors(): void
    {
        $appConfig = require __DIR__ . '/../config/app.php';
        $allowedOrigins = $appConfig['cors_allowed_origins'] ?? [];
        $origin = $_SERVER['HTTP_ORIGIN'] ?? '';

        if ($origin !== '' && in_array($origin, $allowedOrigins, true)) {
            header("Access-Control-Allow-Origin: {$origin}");
            header('Vary: Origin');
            header('Access-Control-Allow-Credentials: true');
        } elseif ($origin === '') {
            // Same-origin or non-browser request
            header('Access-Control-Allow-Origin: http://127.0.0.1:5173');
        }

        header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
        header('Access-Control-Allow-Headers: Authorization, Content-Type, X-Requested-With, Last-Event-ID');
        header('X-Content-Type-Options: nosniff');
        header('X-Frame-Options: SAMEORIGIN');

        if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
            http_response_code(204);
            exit;
        }
    }

    public function dispatch(): void
    {
        self::handleCors();

        $method = $_SERVER['REQUEST_METHOD'];
        $uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

        // Normalize trailing slashes
        if ($uri !== '/' && str_ends_with($uri, '/')) {
            $uri = rtrim($uri, '/');
        }

        foreach ($this->routes as $route) {
            if ($route['method'] !== $method) {
                continue;
            }

            if (preg_match($route['pattern'], $uri, $matches)) {
                $params = array_filter($matches, 'is_string', ARRAY_FILTER_USE_KEY);

                $staff = null;
                if ($route['requiresAuth']) {
                    $staff = \CampusConnect\Auth\AuthMiddleware::authenticate();
                }

                // Parse input body
                $input = [];
                $contentType = $_SERVER['CONTENT_TYPE'] ?? '';
                if (str_contains($contentType, 'application/json')) {
                    $rawBody = file_get_contents('php://input');
                    $input = json_decode($rawBody, true) ?? [];
                } else {
                    $input = $_POST;
                }

                try {
                    $handler = $route['handler'];
                    if (is_array($handler)) {
                        [$class, $action] = $handler;
                        $instance = new $class();
                        $response = $instance->$action($params, $input, $staff);
                    } else {
                        $response = $handler($params, $input, $staff);
                    }

                    if ($response !== null) {
                        self::json($response);
                    }
                    return;
                } catch (Throwable $e) {
                    $appConfig = require __DIR__ . '/../config/app.php';
                    $payload = [
                        'success' => false,
                        'error' => ($appConfig['env'] ?? 'production') === 'development'
                            ? $e->getMessage()
                            : 'Internal server error'
                    ];
                    self::json($payload, 500);
                    return;
                }
            }
        }

        self::json([
            'success' => false,
            'error' => "Endpoint not found: {$method} {$uri}"
        ], 404);
    }

    public static function json(mixed $data, ?int $statusCode = null): void
    {
        if ($statusCode !== null) {
            http_response_code($statusCode);
        }
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }
}
