<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Testing\Fluent\AssertableJson;
use Tests\TestCase;

class AuthApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        RateLimiter::clear('127.0.0.1');
        RateLimiter::clear('203.0.113.10');
    }

    public function test_user_can_register_and_session_is_established(): void
    {
        $response = $this->fromFrontend()->postJson('/api/register', [
            'name' => 'Anna Kowalska',
            'email' => 'anna@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ]);

        $user = User::where('email', 'anna@example.com')->firstOrFail();

        $response
            ->assertCreated()
            ->assertExactJson([
                'data' => [
                    'id' => $user->id,
                    'name' => 'Anna Kowalska',
                    'email' => 'anna@example.com',
                ],
            ]);

        $this->assertAuthenticatedAs($user);
        $this->assertTrue(Hash::check('password123', $user->password));
    }

    public function test_user_can_login_and_me_restores_session_user(): void
    {
        $user = User::factory()->create([
            'name' => 'Anna Kowalska',
            'email' => 'anna@example.com',
            'password' => Hash::make('password123'),
        ]);

        $loginResponse = $this->fromFrontend()->postJson('/api/login', [
            'email' => 'anna@example.com',
            'password' => 'password123',
        ]);

        $loginResponse
            ->assertOk()
            ->assertExactJson([
                'data' => [
                    'id' => $user->id,
                    'name' => 'Anna Kowalska',
                    'email' => 'anna@example.com',
                ],
            ]);

        $this->assertAuthenticatedAs($user);

        $this->getJson('/api/me')
            ->assertOk()
            ->assertExactJson([
                'data' => [
                    'id' => $user->id,
                    'name' => 'Anna Kowalska',
                    'email' => 'anna@example.com',
                ],
            ]);
    }

    public function test_logout_invalidates_session_and_me_requires_authentication(): void
    {
        User::factory()->create([
            'email' => 'anna@example.com',
            'password' => Hash::make('password123'),
        ]);

        $this->fromFrontend()->postJson('/api/login', [
            'email' => 'anna@example.com',
            'password' => 'password123',
        ])->assertOk();

        $this->fromFrontend()->postJson('/api/logout')
            ->assertNoContent();

        $this->assertGuest();

        $this->getJson('/api/me')
            ->assertUnauthorized()
            ->assertExactJson([
                'message' => 'Unauthenticated.',
            ]);
    }

    public function test_invalid_login_returns_generic_unauthorized_message(): void
    {
        User::factory()->create([
            'email' => 'anna@example.com',
            'password' => Hash::make('password123'),
        ]);

        $response = $this->fromFrontend()->postJson('/api/login', [
            'email' => 'anna@example.com',
            'password' => 'wrong-password',
        ]);

        $response
            ->assertUnauthorized()
            ->assertExactJson([
                'message' => 'Invalid credentials.',
            ]);

        $this->assertGuest();

        $this->fromFrontend()->postJson('/api/login', [
            'email' => 'missing@example.com',
            'password' => 'password123',
        ])
            ->assertUnauthorized()
            ->assertExactJson([
                'message' => 'Invalid credentials.',
            ]);

        $this->assertGuest();
    }

    public function test_register_validation_uses_laravel_validation_error_format(): void
    {
        User::factory()->create([
            'email' => 'taken@example.com',
        ]);

        $response = $this->fromFrontend()->postJson('/api/register', [
            'name' => '',
            'email' => 'taken@example.com',
            'password' => 'short',
        ]);

        $response
            ->assertUnprocessable()
            ->assertJson(fn (AssertableJson $json) => $json
                ->where('message', 'The given data was invalid.')
                ->has('errors.name')
                ->has('errors.email')
                ->has('errors.password')
                ->has('errors.password_confirmation')
                ->missing('data')
                ->missing('password')
                ->missing('remember_token')
                ->missing('token')
                ->missing('session_id')
            )
            ->assertJsonMissingPath('data');
    }

    public function test_login_validation_uses_validation_errors_before_credentials_check(): void
    {
        $this->fromFrontend()->postJson('/api/login', [
            'email' => 'not-an-email',
            'password' => '',
        ])
            ->assertUnprocessable()
            ->assertJson(fn (AssertableJson $json) => $json
                ->where('message', 'The given data was invalid.')
                ->has('errors.email')
                ->has('errors.password')
                ->missing('data')
                ->missing('password')
                ->missing('remember_token')
                ->missing('token')
                ->missing('session_id')
            );
    }

    public function test_protected_auth_endpoints_require_session_and_reject_bearer_tokens(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('api-token')->plainTextToken;

        $this->getJson('/api/me')
            ->assertUnauthorized()
            ->assertExactJson([
                'message' => 'Unauthenticated.',
            ]);

        $this->postJson('/api/logout')
            ->assertUnauthorized()
            ->assertExactJson([
                'message' => 'Unauthenticated.',
            ]);

        $this->withToken($token)
            ->getJson('/api/me')
            ->assertUnauthorized()
            ->assertExactJson([
                'message' => 'Unauthenticated.',
            ]);

        $this->withToken($token)
            ->fromFrontend()
            ->postJson('/api/register', [
                'name' => 'Anna Kowalska',
                'email' => 'anna@example.com',
                'password' => 'password123',
                'password_confirmation' => 'password123',
            ])
            ->assertUnauthorized()
            ->assertExactJson([
                'message' => 'Unauthenticated.',
            ]);

        $this->assertDatabaseMissing('users', [
            'email' => 'anna@example.com',
        ]);

        $this->withToken($token)
            ->fromFrontend()
            ->postJson('/api/login', [
                'email' => $user->email,
                'password' => 'password123',
            ])
            ->assertUnauthorized()
            ->assertExactJson([
                'message' => 'Unauthenticated.',
            ]);

        $this->actingAs($user)
            ->withToken($token)
            ->fromFrontend()
            ->postJson('/api/logout')
            ->assertUnauthorized()
            ->assertExactJson([
                'message' => 'Unauthenticated.',
            ]);
    }

    public function test_stateful_auth_mutations_without_csrf_token_return_contract_419(): void
    {
        $this->app->instance('env', 'local');

        $user = User::factory()->create();

        $this->fromFrontend()->postJson('/api/register', [
            'name' => 'Anna Kowalska',
            'email' => 'anna@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ])
            ->assertStatus(419)
            ->assertExactJson([
                'message' => 'CSRF token mismatch.',
            ]);

        $this->fromFrontend()->postJson('/api/login', [
            'email' => 'anna@example.com',
            'password' => 'password123',
        ])
            ->assertStatus(419)
            ->assertExactJson([
                'message' => 'CSRF token mismatch.',
            ]);

        $this->actingAs($user)
            ->fromFrontend()
            ->postJson('/api/logout')
            ->assertStatus(419)
            ->assertExactJson([
                'message' => 'CSRF token mismatch.',
            ]);
    }

    public function test_login_is_throttled_with_contract_message(): void
    {
        for ($i = 0; $i < 6; $i++) {
            $this->fromFrontend()->postJson('/api/login', [
                'email' => 'anna@example.com',
                'password' => 'wrong-password',
            ])->assertUnauthorized();
        }

        $this->fromFrontend()->postJson('/api/login', [
            'email' => 'anna@example.com',
            'password' => 'wrong-password',
        ])
            ->assertTooManyRequests()
            ->assertExactJson([
                'message' => 'Too many attempts. Please try again later.',
            ]);
    }

    public function test_register_is_throttled_with_contract_message(): void
    {
        for ($i = 0; $i < 6; $i++) {
            $this->fromFrontend()->postJson('/api/register', [
                'name' => 'Anna Kowalska',
                'email' => "anna{$i}@example.com",
                'password' => 'password123',
                'password_confirmation' => 'password123',
            ])->assertCreated();
        }

        $this->fromFrontend()->postJson('/api/register', [
            'name' => 'Anna Kowalska',
            'email' => 'anna-limit@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ])
            ->assertTooManyRequests()
            ->assertExactJson([
                'message' => 'Too many attempts. Please try again later.',
            ]);

        $this->fromFrontend('203.0.113.10')->postJson('/api/register', [
            'name' => 'Anna Kowalska',
            'email' => 'anna-other-ip@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ])->assertCreated();
    }

    private function fromFrontend(string $ip = '127.0.0.1'): self
    {
        return $this
            ->withServerVariables([
                'REMOTE_ADDR' => $ip,
            ])
            ->withHeaders([
                'Origin' => 'http://localhost:5173',
                'Referer' => 'http://localhost:5173/auth',
            ]);
    }
}
