<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class IndexRoomsRequest extends FormRequest
{
    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        $rules = [
            'sort' => ['sometimes', 'string', Rule::in(['id', 'name'])],
            'direction' => ['sometimes', 'string', Rule::in(['asc', 'desc'])],
        ];

        foreach (array_keys($this->query()) as $key) {
            if (! array_key_exists($key, $rules)) {
                $rules[$key] = ['prohibited'];
            }
        }

        return $rules;
    }
}
