<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

require_once __DIR__ . '/db.php';

function jsonResponse(array $payload, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function getJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if (!$raw) {
        return $_POST;
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : $_POST;
}

try {
    $db = getDbConnection();
    /** @var PDO $pdo */
    $pdo = $db['pdo'];
    $engine = $db['engine'];
    $action = $_GET['action'] ?? 'list';

    if ($action === 'list' || $action === 'hotels') {
        $hotels = $pdo->query("SELECT * FROM hotels ORDER BY id DESC")->fetchAll();
        $spots  = $pdo->query("SELECT * FROM tourist_spots ORDER BY id DESC")->fetchAll();
        jsonResponse([
            'ok' => true,
            'engine' => $engine,
            'hotels' => $hotels,
            'spots' => $spots,
        ]);
    }

    if ($action === 'add_hotel' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $data = getJsonBody();
        $name = trim((string) ($data['name'] ?? ''));
        $lat = $data['lat'] ?? null;
        $lng = $data['lng'] ?? null;

        if ($name === '' || !is_numeric($lat) || !is_numeric($lng)) {
            jsonResponse(['ok' => false, 'error' => 'Hotel name and valid coordinates (lat, lng) are required.'], 400);
        }

        $stmt = $pdo->prepare(
            "INSERT INTO hotels (name, category, city, lat, lng, price_lkr, photo_url, description)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        );
        $stmt->execute([
            $name,
            trim((string) ($data['category'] ?? 'Hotel')) ?: 'Hotel',
            trim((string) ($data['city'] ?? '')),
            (float) $lat,
            (float) $lng,
            (int) ($data['price_lkr'] ?? 0),
            trim((string) ($data['photo_url'] ?? '')),
            trim((string) ($data['description'] ?? '')),
        ]);

        $id = (int) $pdo->lastInsertId();
        $row = $pdo->prepare("SELECT * FROM hotels WHERE id = ?");
        $row->execute([$id]);
        jsonResponse(['ok' => true, 'engine' => $engine, 'hotel' => $row->fetch()], 201);
    }

    if ($action === 'delete_hotel' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $data = getJsonBody();
        $id = (int) ($data['id'] ?? 0);
        if ($id <= 0) {
            jsonResponse(['ok' => false, 'error' => 'Invalid hotel ID.'], 400);
        }
        $stmt = $pdo->prepare("DELETE FROM hotels WHERE id = ?");
        $stmt->execute([$id]);
        jsonResponse(['ok' => true, 'engine' => $engine]);
    }

    if ($action === 'add_spot' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $data = getJsonBody();
        $name = trim((string) ($data['name'] ?? ''));
        $lat = $data['lat'] ?? null;
        $lng = $data['lng'] ?? null;

        if ($name === '' || !is_numeric($lat) || !is_numeric($lng)) {
            jsonResponse(['ok' => false, 'error' => 'Destination name and valid coordinates (lat, lng) are required.'], 400);
        }

        $stmt = $pdo->prepare(
            "INSERT INTO tourist_spots (name, category, lat, lng, photo_url, description)
             VALUES (?, ?, ?, ?, ?, ?)"
        );
        $stmt->execute([
            $name,
            trim((string) ($data['category'] ?? 'Attraction')) ?: 'Attraction',
            (float) $lat,
            (float) $lng,
            trim((string) ($data['photo_url'] ?? '')),
            trim((string) ($data['description'] ?? '')),
        ]);

        $id = (int) $pdo->lastInsertId();
        $row = $pdo->prepare("SELECT * FROM tourist_spots WHERE id = ?");
        $row->execute([$id]);
        jsonResponse(['ok' => true, 'engine' => $engine, 'spot' => $row->fetch()], 201);
    }

    if ($action === 'delete_spot' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $data = getJsonBody();
        $id = (int) ($data['id'] ?? 0);
        if ($id <= 0) {
            jsonResponse(['ok' => false, 'error' => 'Invalid spot ID.'], 400);
        }
        $stmt = $pdo->prepare("DELETE FROM tourist_spots WHERE id = ?");
        $stmt->execute([$id]);
        jsonResponse(['ok' => true, 'engine' => $engine]);
    }

    jsonResponse(['ok' => false, 'error' => 'Unknown action or invalid HTTP method.'], 400);
} catch (Throwable $e) {
    jsonResponse(['ok' => false, 'error' => $e->getMessage()], 500);
}
