<?php

namespace App\Http\Requests;

use App\Enums\BookingStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class IndexBookingsRequest extends FormRequest
{
    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        $rules = [
            'status' => ['sometimes', 'string', Rule::enum(BookingStatus::class)],
            'sort' => ['sometimes', 'string', Rule::in(['starts_at', 'created_at'])],
            'direction' => ['sometimes', 'string', Rule::in(['asc', 'desc'])],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];

        foreach (array_keys($this->query()) as $key) {
            if (! array_key_exists($key, $rules)) {
                $rules[$key] = ['prohibited'];
            }
        }

        return $rules;
    }
}
