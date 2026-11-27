<?php
declare(strict_types=1);

require __DIR__ . '/db.php';
header('Content-Type: application/json; charset=utf-8');

$action = $_GET['action'] ?? 'list';
$method = $_SERVER['REQUEST_METHOD'];

/** Read JSON request body as array */
function body(): array {
    $raw  = file_get_contents('php://input');
    $data = json_decode($raw ?: '[]', true);
    return is_array($data) ? $data : [];
}

function fail(string $msg, int $code = 400): void {
    http_response_code($code);
    echo json_encode(['error' => $msg]);
    exit;
}

/** Validate + normalise input; returns [date, category, description, amount] */
function validate(array $d): array {
    $date        = trim((string)($d['expense_date'] ?? ''));
    $category    = trim((string)($d['category'] ?? ''));
    $description = trim((string)($d['description'] ?? ''));
    $amount      = $d['amount'] ?? null;

    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
        fail('A valid date (YYYY-MM-DD) is required.');
    }
    if ($category === '' || strlen($category) > 50) {
        fail('Category is required (max 50 chars).');
    }
    if (!is_numeric($amount) || (float)$amount <= 0) {
        fail('Amount must be a number greater than 0.');
    }
    if (strlen($description) > 255) {
        fail('Description is too long (max 255 chars).');
    }
    return [$date, $category, $description, round((float)$amount, 2)];
}

try {
    switch ($action) {

        case 'list': {
            $sql    = "SELECT id, expense_date, category, description, amount FROM expenses WHERE 1 = 1";
            $params = [];

            if (!empty($_GET['from']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['from'])) {
                $sql .= " AND expense_date >= ?";
                $params[] = $_GET['from'];
            }
            if (!empty($_GET['to']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['to'])) {
                $sql .= " AND expense_date <= ?";
                $params[] = $_GET['to'];
            }
            $sql .= " ORDER BY expense_date DESC, id DESC";

            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $rows = $stmt->fetchAll();

            echo json_encode([
                'data'  => $rows,
                'total' => round(array_sum(array_column($rows, 'amount')), 2),
                'count' => count($rows),
            ]);
            break;
        }

        case 'create': {
            if ($method !== 'POST') fail('POST required', 405);
            $stmt = $pdo->prepare(
                "INSERT INTO expenses (expense_date, category, description, amount) VALUES (?, ?, ?, ?)"
            );
            $stmt->execute(validate(body()));
            echo json_encode(['ok' => true, 'id' => (int)$pdo->lastInsertId()]);
            break;
        }

        case 'update': {
            if ($method !== 'POST') fail('POST required', 405);
            $data = body();
            $id   = (int)($data['id'] ?? 0);
            if ($id <= 0) fail('Invalid id.');

            [$date, $category, $description, $amount] = validate($data);

            $stmt = $pdo->prepare(
                "UPDATE expenses
                    SET expense_date = ?, category = ?, description = ?, amount = ?
                  WHERE id = ?"
            );
            $stmt->execute([$date, $category, $description, $amount, $id]);
            echo json_encode(['ok' => true]);
            break;
        }

        case 'delete': {
            if ($method !== 'POST') fail('POST required', 405);
            $id = (int)(body()['id'] ?? 0);
            if ($id <= 0) fail('Invalid id.');

            $stmt = $pdo->prepare("DELETE FROM expenses WHERE id = ?");
            $stmt->execute([$id]);
            echo json_encode(['ok' => true]);
            break;
        }

        default:
            fail('Unknown action.', 404);
    }
} catch (Throwable $e) {
    error_log('API error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Server error.']);
}