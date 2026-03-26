package com.demo.order.exception;

import com.demo.order.dto.OrderResponse;
import java.math.BigDecimal;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(MethodArgumentNotValidException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public OrderResponse handleValidation() {
        return new OrderResponse(null, "INVALID", BigDecimal.ZERO, null, "Validation failed");
    }

    @ExceptionHandler(Exception.class)
    @ResponseStatus(HttpStatus.INTERNAL_SERVER_ERROR)
    public OrderResponse handleOther(Exception ex) {
        return new OrderResponse(null, "ERROR", BigDecimal.ZERO, null, ex.getMessage());
    }
}
