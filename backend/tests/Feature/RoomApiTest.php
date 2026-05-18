<?php

namespace Tests\Feature;

use App\Models\Room;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RoomApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_rooms_index_returns_empty_data_wrapper_when_no_rooms_exist(): void
    {
        $this->getJson('/api/rooms')
            ->assertOk()
            ->assertHeader('Content-Type', 'application/json')
            ->assertExactJson([
                'data' => [],
            ]);
    }

    public function test_rooms_index_is_public_and_returns_contract_shape_sorted_by_id_by_default(): void
    {
        $conference = new Room([
            'name' => 'Conference Room',
            'capacity' => 12,
        ]);
        $conference->id = 20;
        $conference->save();

        $small = new Room([
            'name' => 'Small Meeting Room',
            'capacity' => 4,
        ]);
        $small->id = 10;
        $small->save();

        $this->getJson('/api/rooms')
            ->assertOk()
            ->assertExactJson([
                'data' => [
                    [
                        'id' => $small->id,
                        'name' => 'Small Meeting Room',
                        'capacity' => 4,
                    ],
                    [
                        'id' => $conference->id,
                        'name' => 'Conference Room',
                        'capacity' => 12,
                    ],
                ],
            ]);
    }

    public function test_rooms_index_supports_contract_sorting(): void
    {
        $conference = Room::create([
            'name' => 'Conference Room',
            'capacity' => 12,
        ]);
        $small = Room::create([
            'name' => 'Small Meeting Room',
            'capacity' => 4,
        ]);
        $board = Room::create([
            'name' => 'Board Room',
            'capacity' => 8,
        ]);

        $this->getJson('/api/rooms?sort=name')
            ->assertOk()
            ->assertJsonPath('data.0.id', $board->id)
            ->assertJsonPath('data.1.id', $conference->id)
            ->assertJsonPath('data.2.id', $small->id);

        $this->getJson('/api/rooms?sort=name&direction=desc')
            ->assertOk()
            ->assertJsonPath('data.0.id', $small->id)
            ->assertJsonPath('data.1.id', $conference->id)
            ->assertJsonPath('data.2.id', $board->id);

        $this->getJson('/api/rooms?sort=id&direction=desc')
            ->assertOk()
            ->assertJsonPath('data.0.id', $board->id)
            ->assertJsonPath('data.1.id', $small->id)
            ->assertJsonPath('data.2.id', $conference->id);

        $this->getJson('/api/rooms?direction=desc')
            ->assertOk()
            ->assertJsonPath('data.0.id', $board->id)
            ->assertJsonPath('data.1.id', $small->id)
            ->assertJsonPath('data.2.id', $conference->id);
    }

    public function test_rooms_index_rejects_invalid_query_parameters(): void
    {
        $response = $this->getJson('/api/rooms?sort=capacity')
            ->assertUnprocessable()
            ->assertJsonPath('message', 'The given data was invalid.')
            ->assertJsonPath('errors.sort.0', 'The selected sort is invalid.')
            ->assertJsonMissingPath('data');
        $this->assertIsArray($response->json('errors.sort'));

        $response = $this->getJson('/api/rooms?direction=sideways')
            ->assertUnprocessable()
            ->assertJsonPath('message', 'The given data was invalid.')
            ->assertJsonPath('errors.direction.0', 'The selected direction is invalid.')
            ->assertJsonMissingPath('data');
        $this->assertIsArray($response->json('errors.direction'));

        $response = $this->getJson('/api/rooms?sort[]=id')
            ->assertUnprocessable()
            ->assertJsonPath('message', 'The given data was invalid.')
            ->assertJsonPath('errors.sort.0', 'The sort field must be a string.')
            ->assertJsonMissingPath('data');
        $this->assertIsArray($response->json('errors.sort'));

        $response = $this->getJson('/api/rooms?direction[]=asc')
            ->assertUnprocessable()
            ->assertJsonPath('message', 'The given data was invalid.')
            ->assertJsonPath('errors.direction.0', 'The direction field must be a string.')
            ->assertJsonMissingPath('data');
        $this->assertIsArray($response->json('errors.direction'));

        $response = $this->getJson('/api/rooms?page=2')
            ->assertUnprocessable()
            ->assertJsonPath('message', 'The given data was invalid.')
            ->assertJsonPath('errors.page.0', 'The page field is prohibited.')
            ->assertJsonMissingPath('data');
        $this->assertIsArray($response->json('errors.page'));

        $response = $this->getJson('/api/rooms?sort=')
            ->assertUnprocessable()
            ->assertJsonPath('message', 'The given data was invalid.')
            ->assertJsonPath('errors.sort.0', 'The sort field must be a string.')
            ->assertJsonMissingPath('data');
        $this->assertIsArray($response->json('errors.sort'));

        $response = $this->getJson('/api/rooms?direction=')
            ->assertUnprocessable()
            ->assertJsonPath('message', 'The given data was invalid.')
            ->assertJsonPath('errors.direction.0', 'The direction field must be a string.')
            ->assertJsonMissingPath('data');
        $this->assertIsArray($response->json('errors.direction'));
    }
}
